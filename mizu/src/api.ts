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
} from "./api-schema";
import { createMizuEndpoint } from "./lib/endpoint";
import { InitCheckOutResult, isFree } from "./lib/utils";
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
			model: "customers",
			where: { internalId: customerId },
		});

		if (!customer) {
			throw new Error("Internal error customer not found.");
		}

		const [newPlan] = await db.findMany({
			model: "plans",
			where: {
				id: planId,
			},
			limit: 1,
			sortBy: {
				field: "version",
				direction: "desc",
			},
		});

		if (!newPlan) {
			throw new Error("Internal error plan not found.");
		}

		const currentSub = await db.findOne({
			model: "subscriptions",
			where: {
				customerId: customer.internalId,
				status: "active",
			},
		});

		const currentPlan = await db.findOne({
			model: "plans",
			where: {
				internalId: currentSub?.planInternalId,
			},
		});

		const direction = classify(currentPlan ?? null, newPlan);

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

		const isFreePlan = isFree(newPlan);

		if (isFreePlan) {
			data.status = "active";
			data.periodStart = new Date().toISOString();
			data.periodEnd = "";
		}

		const sub = await db.create({ model: "subscriptions", data });

		const methods = plugins[provider];
		let result: InitCheckOutResult | null = null;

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
			await db.update({
				model: "subscriptions",
				where: {
					internalId: currentSub?.internalId,
				},
				update: {
					status: "cancelled",
				},
			});

			result = await methods?.onUpGrade?.({
				customer,
				plan: newPlan,
				previousPlan: currentPlan as MizuPlan,
				sub,
				previousSub: currentSub as MizuSubscription,
			});
		} else if (direction === "downgrade") {
			await db.update({
				model: "subscriptions",
				where: {
					internalId: currentSub?.internalId,
				},
				update: {
					status: "cancelled",
				},
			});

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
			model: "entitlements",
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
			model: "entitlements",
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
			model: "entitlements",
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
	{ method: "GET", input: GetCustomerInbound },
	async (ctx): Promise<GetCustomerResult> => {
		const db = ctx.context.adapter;
		const { customerId } = ctx.body;

		const customer = await db.findOne({
			model: "customers",
			where: {
				internalId: customerId,
			},
		});

		return {
			customer: customer ?? null,
		};
	},
);

export const upsertCustomer = createMizuEndpoint(
	"/upsert-customer",
	{ method: "POST", input: UpsertCustomerInbound },
	async (ctx) => {
		const db = ctx.context.adapter;
		const body = ctx.body as UpsertCustomerParams;

		const filters = [];

		if (body?.email?.length) {
			filters.push({
				email: body.email,
			});
		}

		if (body?.customerId?.length) {
			filters.push({
				internalId: body.customerId,
			});
		}

		const existingCustomer = await db.findOne({
			model: "customers",
			where: {
				OR: filters,
			},
		});

		if (existingCustomer) {
			return existingCustomer;
		}

		const data = {} as NewCustomer;

		if (body.email) {
			data.email = body.email;
		}

		if (body.name) {
			data.name = body.name;
		}

		const newCustomer = await db.create({
			model: "customers",
			data,
		});

		if (!newCustomer) return null;

		return newCustomer;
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

		if (!customerId || !reference) return;

		const existing = await db.findOne({
			model: "subscriptions",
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
			model: "plans",
			where: { internalId: existing?.planInternalId },
		});

		if (!plan) {
			throw new Error("Plan not found");
		}

		if (result.handle === "setActiveOnInitialCheckOut") {
			const activeSub = await db.update({
				model: "subscriptions",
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

			let entitlements = await db.findOne({
				model: "entitlements",
				where: {
					planId: plan.id,
					planInternalId: plan.internalId,
				},
			});

			if (!entitlements) {
				// Create entitlements
				entitlements = await db.create({
					model: "entitlements",
					data: {
						customerId,
						planId: plan.id,
						planInternalId: plan.internalId,
						features: fromAnyFeatureToEntitlements(
							plan.includes,
						),
					},
				});
			} else {
				entitlements = await db.update({
					model: "entitlements",
					where: {
						internalId: entitlements.internalId,
					},
					update: {
						features: fromAnyFeatureToEntitlements(
							plan.includes,
						),
					},
				});
			}
		} else if (result.handle === "setCancelledOnInitialCheckOut") {
			await db.update({
				model: "subscriptions",
				where: { internalId: existing.internalId },
				update: {
					status: "cancelled",
					periodEnd: new Date().toISOString(),
				},
			});
		} else if (result.handle === "acknowledgeRecurringCharge") {
			const entitlements = await db.findOne({
				model: "entitlements",
				where: {
					planId: plan.id,
					planInternalId: plan.internalId,
				},
			});

			await db.update({
				model: "entitlements",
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

		return Response.json({ msg: "Ok" });
	},
);
