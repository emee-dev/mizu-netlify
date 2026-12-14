import {
	CheckInbound,
	CheckResult,
	classify,
	GetCustomerInbound,
	GetCustomerResult,
	ReportInbound,
	ReportResult,
	SubscribeInbound,
	SubscribeResult,
	UpsertCustomerInbound,
	UpsertCustomerParams,
	UpsertCustomerResult,
} from "./api-schema";
import { createMizuEndpoint } from "./lib/endpoint";
import { InitCheckOutResult, isFree, isFreeRemote } from "./lib/utils";
import {
	fromAnyFeatureToEntitlements,
	MizuPlan,
	MizuSubscription,
	NewCustomer,
	NewMeteredFeature,
	NewSubscription,
} from "./schema";

export const subscribe = createMizuEndpoint(
	"/subscribe",
	{ method: "POST", input: SubscribeInbound },
	async (ctx): Promise<SubscribeResult> => {
		const db = ctx.context.adapter;
		const plugins = ctx.context.plugins;

		const { customerId, planId, provider } = ctx.body;

		const customer = await db.findOne({
			model: "mizu_customers",
			where: { internalId: customerId },
		});

		if (!customer) {
			throw new Error("Internal error customer not found.");
		}

		const plans = await db.findMany({
			model: "mizu_plans",
			where: {
				id: planId,
			},
			limit: 1,
			sortBy: {
				field: "version",
				direction: "desc",
			},
		});

		const newPlan: MizuPlan | undefined = plans?.[0];

		if (!newPlan) {
			throw new Error("Internal error plan not found.");
		}

		const currentSub = await db.findOne({
			model: "mizu_subscriptions",
			where: {
				customerId: customer.internalId,
				status: "active",
			},
		});

		let currentPlan = null;

		if (currentSub?.planInternalId) {
			currentPlan = await db.findOne({
				model: "mizu_plans",
				where: {
					internalId: currentSub.planInternalId,
				},
			});
		}

		const direction = classify(currentPlan, newPlan);

		if (!direction) {
			throw new Error(
				"Subscription error unable to process this request.",
			);
		}

		const reference = `mizu_${crypto.randomUUID()}`;

		const data = {
			customerId: customer.internalId,
			periodStart: "",
			periodEnd: "",
			planId: newPlan.id,
			planInternalId: newPlan.internalId,
			status: "pending",
			reference,
		} satisfies NewSubscription;

		const isFreePlan = isFreeRemote(newPlan);

		if (isFreePlan) {
			data.status = "active";
			data.periodStart = new Date().toISOString();
			data.periodEnd = "";
		}

		const sub = await db.create({ model: "mizu_subscriptions", data });

		const methods = plugins[provider];
		let result: InitCheckOutResult | null = null;

		if (
			isFreePlan &&
			(direction === "new" || direction === "downgrade")
		) {
			// Remove previous entitlements
			await db.delete({
				model: "mizu_entitlements",
				where: {
					customerId: customer.internalId,
				},
			});

			await db.create({
				model: "mizu_entitlements",
				data: {
					customerId: customer.internalId,
					planId: newPlan.id,
					planInternalId: newPlan.internalId,
					features: fromAnyFeatureToEntitlements(
						newPlan.includes,
					),
				},
			});
		}

		console.log("New sub: ", sub);

		if (direction === "new") {
			if (isFreePlan) {
				await methods?.onFree?.({
					customer,
					previousPlan: currentPlan as MizuPlan,
					plan: newPlan,
					sub,
					previousSub: currentSub as MizuSubscription,
				});
			}

			if (!isFreePlan) {
				result = await methods?.onPaid?.({
					customer,
					sub,
					plan: newPlan,
				});
			}
		} else if (direction === "upgrade") {
			if (currentSub?.internalId) {
				await db.update({
					model: "mizu_subscriptions",
					where: {
						internalId: currentSub?.internalId,
					},
					update: {
						status: "cancelled",
					},
				});
			}

			result = await methods?.onUpGrade?.({
				customer,
				plan: newPlan,
				previousPlan: currentPlan as MizuPlan,
				sub,
				previousSub: currentSub as MizuSubscription,
			});
		} else if (direction === "downgrade") {
			if (currentSub?.internalId) {
				await db.update({
					model: "mizu_subscriptions",
					where: {
						internalId: currentSub?.internalId,
					},
					update: {
						status: "cancelled",
					},
				});
			}

			if (isFreePlan) {
				await methods?.onFree?.({
					customer,
					plan: newPlan,
					previousPlan: currentPlan as MizuPlan,
					sub,
					previousSub: currentSub as MizuSubscription,
				});
			}

			if (!isFreePlan) {
				result = await methods.onDownGrade({
					customer,
					plan: newPlan,
					previousPlan: currentPlan as MizuPlan,
					sub,
					previousSub: currentSub as MizuSubscription,
				});
			}
		} else if (direction === "same") {
			return { checkout_url: null };
		}

		return result;
	},
);

export const check = createMizuEndpoint(
	"/check",
	{ method: "POST", input: CheckInbound },
	async (ctx): Promise<CheckResult> => {
		const db = ctx.context.adapter;
		const { customerId, featureId } = ctx.body;

		const entitlement = await db.findOne({
			model: "mizu_entitlements",
			where: {
				customerId: customerId,
			},
		});

		if (!entitlement) {
			return {
				allowed: false,
				balance: 0,
				limit: 0,
				unlimited: false,
			};
		}

		const feature = entitlement?.features?.find(
			(item) => item?.id === featureId,
		);

		if (!feature) {
			return {
				allowed: false,
				balance: 0,
				limit: 0,
				unlimited: false,
			};
		}

		if (feature.type === "boolean") {
			return {
				allowed: true,
				balance: 0,
				limit: 0,
				unlimited: false,
			};
		}

		if (feature.type === "metered" && feature.limit === "unlimited") {
			return {
				allowed: true,
				balance: 0,
				limit: feature.limit,
				unlimited: true,
			};
		}

		return {
			allowed: feature.balance > 0,
			balance: feature.balance,
			limit: feature.limit === "unlimited" ? 0 : feature.limit,
			unlimited: false,
		};
	},
);

export const report = createMizuEndpoint(
	"/report",
	{ method: "POST", input: ReportInbound },
	async (ctx): Promise<ReportResult> => {
		const db = ctx.context.adapter;
		const { amount, customerId, featureId } = ctx.body;

		const entitlement = await db.findOne({
			model: "mizu_entitlements",
			where: {
				customerId: customerId,
			},
		});

		if (!entitlement) {
			return {
				success: false,
				balance: 0,
				limit: 0,
				unlimited: false,
			};
		}

		const editFeature = entitlement.features.map((f) => {
			if (f.id === featureId && f.type === "metered") {
				const newBal = Math.max(0, f.balance - amount);

				return { ...f, balance: newBal };
			}

			return f;
		});

		const r = await db.update({
			model: "mizu_entitlements",
			update: {
				features: editFeature,
			},
			where: {
				internalId: entitlement.internalId,
			},
		});

		if (!r) {
			return {
				success: false,
				balance: 0,
				limit: 0,
				unlimited: false,
			};
		}

		const modifiedFeature = r?.features.find(
			(item) => item.id === featureId && item.type === "metered",
		) as NewMeteredFeature | undefined;

		if (!modifiedFeature) {
			return {
				success: false,
				balance: 0,
				limit: 0,
				unlimited: false,
			};
		}

		return {
			success: true,
			balance: modifiedFeature.balance,
			limit: modifiedFeature.limit,
			unlimited: modifiedFeature.limit === "unlimited",
		};
	},
);

export const getCustomer = createMizuEndpoint(
	"/get-customer",
	{ method: "POST", input: GetCustomerInbound },
	async (ctx): Promise<GetCustomerResult> => {
		const db = ctx.context.adapter;
		const { customerId } = ctx.body;

		if (!customerId.length) {
			return {
				customer: null,
				subscription: null,
				plan: null,
			};
		}

		const customer = await db.findOne({
			model: "mizu_customers",
			where: {
				internalId: customerId,
			},
		});

		let activeSub = null;

		if (customer?.internalId) {
			activeSub = await db.findOne({
				model: "mizu_subscriptions",
				where: {
					customerId: customer?.internalId,
					status: "active",
				},
			});
		}

		let activePlan = null;
		if (activeSub?.planInternalId) {
			activePlan = await db.findOne({
				model: "mizu_plans",
				where: {
					internalId: activeSub?.planInternalId,
				},
			});
		}

		const result = {
			customer,
			subscription: activeSub,
			plan: activePlan,
		};

		return result;
	},
);

export const upsertCustomer = createMizuEndpoint(
	"/upsert-customer",
	{ method: "POST", input: UpsertCustomerInbound },
	async (ctx): Promise<UpsertCustomerResult> => {
		const db = ctx.context.adapter;
		const body = ctx.body as UpsertCustomerParams;

		const filters = [];

		if (body?.email?.length) {
			filters.push({
				email: body.email,
			});
		}

		if (body?.externalId?.length) {
			filters.push({
				externalId: body.externalId,
			});
		}

		const existingCustomer = await db.findOne({
			model: "mizu_customers",
			where: {
				AND: filters,
			},
		});

		if (existingCustomer) {
			return existingCustomer;
		}

		const data = {} as NewCustomer;

		if (body?.name?.length) {
			data.name = body.name;
		}

		if (body?.email?.length) {
			data.email = body.email;
		}

		if (body?.externalId?.length) {
			data.externalId = body.externalId;
		}

		const newCustomer = await db.create({
			model: "mizu_customers",
			data,
		});

		return newCustomer ?? null;
	},
);

export const webhook = createMizuEndpoint(
	"/webhook/:id",
	{ method: "POST", cloneRequest: true },
	async (ctx) => {
		const pluginId = ctx.params.id;
		const db = ctx.context.adapter;
		const plugins = ctx.context.plugins;

		const methods = plugins[pluginId];
		const result = await methods?.onWebhook?.(ctx.body);

		if (!result) {
			return Response.json(
				"Internal server error webhook handler not found.",
				{ status: 500 },
			);
		}

		const customerId = result.data?.customerId;
		const reference = result.data?.reference;

		if (!customerId?.length || !reference?.length) return;

		const existing = await db.findOne({
			model: "mizu_subscriptions",
			where: {
				reference,
				customerId,
				status: "pending",
			},
		});

		if (!existing) {
			throw new Error("Subscription not found");
		}

		const plan = await db.findOne({
			model: "mizu_plans",
			where: { internalId: existing.planInternalId },
		});

		if (!plan) {
			throw new Error("Plan not found");
		}

		if (result.handle === "setActiveOnInitialCheckOut") {
			const activeSub = await db.update({
				model: "mizu_subscriptions",
				where: { internalId: existing.internalId },
				update: {
					status: "active",

					// ISO date string
					periodStart: "",
					periodEnd: "",
				},
			});

			if (!activeSub) {
				throw new Error(
					"Internal error: unable to update active subscription",
				);
			}

			// Remove previous entitlements
			await db.delete({
				model: "mizu_entitlements",
				where: {
					customerId,
				},
			});

			// Create entitlements
			await db.create({
				model: "mizu_entitlements",
				data: {
					customerId,
					planId: plan.id,
					planInternalId: plan.internalId,
					features: fromAnyFeatureToEntitlements(
						plan.includes,
					),
				},
			});

			// let entitlements = await db.findOne({
			// 	model: "mizu_entitlements",
			// 	where: {
			// 		planId: plan.id,
			// 		planInternalId: plan.internalId,
			// 	},
			// });

			// if (!entitlements) {
			// 	// Create entitlements
			// 	entitlements = await db.create({
			// 		model: "mizu_entitlements",
			// 		data: {
			// 			customerId,
			// 			planId: plan.id,
			// 			planInternalId: plan.internalId,
			// 			features: fromAnyFeatureToEntitlements(
			// 				plan.includes,
			// 			),
			// 		},
			// 	});
			// } else {
			// 	entitlements = await db.update({
			// 		model: "mizu_entitlements",
			// 		where: {
			// 			internalId: entitlements.internalId,
			// 		},
			// 		update: {
			// 			features: fromAnyFeatureToEntitlements(
			// 				plan.includes,
			// 			),
			// 		},
			// 	});
			// }
		} else if (result.handle === "setCancelledOnInitialCheckOut") {
			await db.update({
				model: "mizu_subscriptions",
				where: { internalId: existing.internalId },
				update: {
					status: "cancelled",
					periodEnd: new Date().toISOString(),
				},
			});
		} else if (result.handle === "acknowledgeRecurringCharge") {
			const entitlements = await db.findOne({
				model: "mizu_entitlements",
				where: {
					planId: plan.id,
					planInternalId: plan.internalId,
				},
			});

			if (entitlements?.internalId) {
				await db.update({
					model: "mizu_entitlements",
					where: {
						internalId: entitlements?.internalId,
					},
					update: {
						features: fromAnyFeatureToEntitlements(
							plan.includes,
						),
					},
				});
			}
		}

		return Response.json({ msg: "Ok" });
	},
);
