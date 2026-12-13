import { createMizuEndpoint, MizuContext } from "../../lib/endpoint";
import { definePlugin } from "../../lib/utils";
import { z } from "zod";
import { Temporal } from "temporal-polyfill";
import { getSchema } from "./schema";

const schema = getSchema();
type DB = MizuContext<typeof schema>["adapter"];

const MAX_BATCH = 30;
const LOCK_TIMEOUT_MS = 10 * 60_000; // reclaim tasks from a crashed run
const CHECKOUT_TTL_MS = 30 * 60_000; // abandoned checkouts get cancelled

const checkoutData = z.object({
	customerId: z.string(),
	amount: z.number(),
	sessionId: z.string(),
});

const PaidSchema = z.object({
	type: z.literal("checkout-paid"),
	data: checkoutData,
});

const CancelledSchema = z.object({
	type: z.literal("checkout-cancelled"),
	data: checkoutData,
});

export const EventsSchema = z.object({
	type: z.union([
		z.literal("checkout.paid"),
		z.literal("checkout.payment_failed"),
		z.literal("invoice.billed"),
		z.literal("invoice.failed"),
	]),
	data: z.object({
		reference: z.string(),
		customerId: z.string().optional(),
	}),
});

export type EventParams = z.infer<typeof EventsSchema>;

/* ---------- dates ---------- */

function toUnit(interval: string) {
	const unit = `${interval.replace(/s$/, "")}s`; // "month" -> "months"
	if (
		![
			"seconds",
			"minutes",
			"hours",
			"days",
			"weeks",
			"months",
			"years",
		].includes(unit)
	) {
		throw new Error(`Unsupported interval: ${interval}`);
	}
	return unit;
}

// start + (count * interval). Always computed from the anchor, so
// Jan 31 -> Feb 28 -> Mar 31 (no drifting to the 28th forever).
function addIntervals(anchor: Date, interval: string, count: number): Date {
	const unit = toUnit(interval);
	const next = Temporal.Instant.fromEpochMilliseconds(anchor.getTime())
		.toZonedDateTimeISO("UTC")
		.add({ [unit]: count });
	return new Date(next.epochMilliseconds);
}
async function createTask(
	db: DB,
	session: any,
	event: EventParams["type"],
	now: Date,
) {
	return db.create({
		model: "stripeTasks",
		data: {
			subscriptionId: session.internalId,
			interval: session.interval ?? "",
			status: "scheduled",
			event,
			anchorAt: now,
			cycle: 0,
			nextRunAt: now,
			attempts: 0,
		},
	});
}

async function stopTask(db: DB, taskId: string) {
	await db.update({
		model: "stripeTasks",
		where: { internalId: taskId },
		update: { status: "cancelled", cancelledAt: new Date() },
	});
}

// Claims a task, sends its event, then schedules what comes next.
// A failed delivery stays scheduled and is retried on the next poll.
async function runTask(db: DB, task: any, webhookURL: string) {
	// only update if nobody else claimed or cancelled it in the meantime
	const claimed = await db.update({
		model: "stripeTasks",
		where: { internalId: task.internalId, status: task.status },
		update: { status: "processing", lockedAt: new Date() },
	});
	if (!claimed) return "skipped";

	const release = (update: Record<string, unknown>) =>
		db.update({
			model: "stripeTasks",
			where: { internalId: task.internalId, status: "processing" },
			update: { lockedAt: null, ...update },
		});

	try {
		const session = await db.findOne({
			model: "stripeSessions",
			where: { internalId: task.subscriptionId },
		});
		const now = new Date();
		const dueCancel =
			task.cancelledAt && new Date(task.cancelledAt) <= now;
		const inactive =
			task.event !== "checkout.payment_failed" &&
			session?.status !== "active";

		if (!session || dueCancel || inactive) {
			if (session && dueCancel) {
				await db.update({
					model: "stripeSessions",
					where: { internalId: session.internalId },
					update: { status: "cancelled" },
				});
			}
			await stopTask(db, task.internalId);
			return "cancelled";
		}

		const res = await fetch(webhookURL, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				type: task.event,
				data: {
					reference: session.reference,
					customerId: session.customerId ?? "",
				},
			} satisfies EventParams),
			signal: AbortSignal.timeout(10_000),
		});
		if (!res.ok) throw new Error(`Webhook responded ${res.status}`);

		// one-off purchase or failed checkout: nothing left to do
		if (task.event === "checkout.payment_failed" || !task.interval) {
			await release({ status: "done", attempts: 0 });
			return "sent";
		}

		const anchor = new Date(task.anchorAt);
		let cycle = task.cycle;
		if (task.event === "invoice.billed") {
			// if polls were missed, bill once and skip ahead to the current period
			do cycle++;
			while (addIntervals(anchor, task.interval, cycle + 1) <= now);

			await db.update({
				model: "stripeSessions",
				where: { internalId: session.internalId },
				update: {
					periodStart: addIntervals(
						anchor,
						task.interval,
						cycle,
					).toISOString(),
					periodEnd: addIntervals(
						anchor,
						task.interval,
						cycle + 1,
					).toISOString(),
				},
			});
		}

		await release({
			status: "scheduled",
			event: "invoice.billed",
			cycle,
			attempts: 0,
			nextRunAt: addIntervals(anchor, task.interval, cycle + 1),
			...(task.event === "invoice.billed" && { lastBilledAt: now }),
		});
		return "sent";
	} catch (error) {
		console.error("Stripe task failed", task.internalId, error);
		await release({ status: "scheduled", attempts: task.attempts + 1 });
		return "failed";
	}
}

async function cancelPending(
	db: DB,
	sessionId: string,
	customerId: string | undefined,
	webhookURL: string,
) {
	const session = await db.update({
		model: "stripeSessions",
		where: { internalId: sessionId, status: "pending" },
		update: { status: "cancelled", ...(customerId && { customerId }) },
	});
	if (!session) return false;

	const task = await createTask(
		db,
		session,
		"checkout.payment_failed",
		new Date(),
	);
	await runTask(db, task, webhookURL);
	return true;
}

// Silently stop everything under a reference (Mizu already knows it is changing plans)
async function cancelByReference(db: DB, reference: string) {
	const sessions = await db.findMany({
		model: "stripeSessions",
		where: { reference },
	});

	for (const session of sessions) {
		await db.update({
			model: "stripeSessions",
			where: { internalId: session.internalId },
			update: { status: "cancelled" },
		});

		const tasks = await db.findMany({
			model: "stripeTasks",
			where: { subscriptionId: session.internalId },
		});

		for (const task of tasks) {
			await stopTask(db, task.internalId);
		}
	}
}

function createCheckout(webhookURL: string) {
	return createMizuEndpoint(
		"/stripe/create-checkout",
		{ method: "POST", input: PaidSchema, schema },
		async (ctx) => {
			const db = ctx.context.adapter;
			const { sessionId, customerId } = ctx.body.data;

			const existing = await db.findOne({
				model: "stripeSessions",
				where: { internalId: sessionId, status: "pending" },
			});
			if (!existing)
				return { ok: false, error: "No pending session" };

			const product = await db.findOne({
				model: "stripeProducts",
				where: { internalId: existing.stripeProductInternalId },
			});
			if (!product)
				throw new Error(
					"Stripe sessions requires a valid product.",
				);

			const now = new Date();
			// "pending" in the where clause stops a double click activating twice
			const session = await db.update({
				model: "stripeSessions",
				where: { internalId: sessionId, status: "pending" },
				update: {
					status: "active",
					customerId,
					periodStart: now.toISOString(),
					periodEnd: product.interval
						? addIntervals(
								now,
								product.interval,
								1,
							).toISOString()
						: null,
				},
			});
			if (!session)
				return { ok: false, error: "Already processed" };

			const task = await createTask(
				db,
				session,
				"checkout.paid",
				now,
			);
			await runTask(db, task, webhookURL);
			return { ok: true };
		},
	);
}

function cancelCheckout(webhookURL: string) {
	return createMizuEndpoint(
		"/stripe/cancel-checkout",
		{ method: "POST", input: CancelledSchema, schema },
		async (ctx) => {
			const { sessionId, customerId } = ctx.body.data;
			const ok = await cancelPending(
				ctx.context.adapter,
				sessionId,
				customerId,
				webhookURL,
			);
			return { ok };
		},
	);
}

function poll(webhookURL: string) {
	return createMizuEndpoint(
		"/stripe/poll",
		{ method: "GET", schema },
		async (ctx) => {
			const db = ctx.context.adapter;
			const now = Date.now();

			const abandoned = await db.findMany({
				model: "stripeSessions",
				limit: MAX_BATCH,
				where: {
					status: "pending",
					createdAt: {
						lte: new Date(now - CHECKOUT_TTL_MS),
					},
				},
			});
			for (const s of abandoned)
				await cancelPending(
					db,
					s.internalId,
					undefined,
					webhookURL,
				);

			const stuck = await db.findMany({
				model: "stripeTasks",
				limit: MAX_BATCH,
				where: {
					status: "processing",
					lockedAt: {
						lte: new Date(now - LOCK_TIMEOUT_MS),
					},
				},
			});
			const due = await db.findMany({
				model: "stripeTasks",
				limit: MAX_BATCH,
				where: {
					status: "scheduled",
					nextRunAt: { lte: new Date(now) },
				},
			});

			const results = {
				sent: 0,
				failed: 0,
				cancelled: 0,
				skipped: 0,
			};
			// one at a time, on purpose
			for (const task of [...stuck, ...due]) {
				results[await runTask(db, task, webhookURL)]++;
			}
			return { abandoned: abandoned.length, ...results };
		},
	);
}

export const stripe = ({
	webhookURL = "http://localhost:3000/api/mizu/webhooks/stripe",
}: {
	webhookURL?: string;
} = {}) => {
	return definePlugin({
		id: "stripe",
		schema: schema,
		methods(db) {
			async function startCheckout(args: any) {
				// look up the product first, so a bad plan doesn't cancel the old one
				const product = await db.findOne({
					model: "stripeProducts",
					where: { mizuInternalId: args.plan.internalId },
				});
				if (!product)
					throw new Error(
						"Checkout error product not found.",
					);

				if (args.previousSub)
					await cancelByReference(
						db,
						args.previousSub.reference,
					);

				const session = await db.create({
					model: "stripeSessions",
					data: {
						reference: args.sub.reference,
						status: "pending",
						interval: product.interval,
						stripeProductInternalId: product.internalId,
						createdAt: new Date(),
					},
				});
				return {
					checkout_url: `/checkout/${session.internalId}`,
				};
			}

			return {
				onPaid: startCheckout,
				onUpGrade: startCheckout,
				onDownGrade: startCheckout,
				async createPlans(plans) {
					for (const plan of plans) {
						const data = {
							id: plan.id,
							amount: plan.amount ?? 0,
							interval: plan.interval ?? "", // "" = no recurring billing
						};
						// fail at boot, not in the middle of a checkout
						if (data.interval) toUnit(data.interval); // throws if unsupported

						const where = {
							mizuInternalId: plan.internalId,
						};
						const existing = await db.findOne({
							model: "stripeProducts",
							where,
						});

						if (!existing) {
							try {
								await db.create({
									model: "stripeProducts",
									data: {
										...data,
										...where,
									},
								});
							} catch (error) {
								// another instance may have created it first
								if (
									!(await db.findOne({
										model: "stripeProducts",
										where,
									}))
								) {
									throw error;
								}
							}
						} else if (
							existing.id !== data.id ||
							existing.amount !== data.amount ||
							existing.interval !== data.interval
						) {
							await db.update({
								model: "stripeProducts",
								where,
								update: data,
							});
						}
					}
				},
				deletePlans() {
					// todo!()
				},
				async onWebhook(args) {
					const parsed = EventsSchema.safeParse(args);
					if (!parsed.success)
						throw new Error("Invalid webhook event");

					const { type, data } = parsed.data;
					const payload = {
						customerId: data.customerId ?? "",
						reference: data.reference,
					};

					switch (type) {
						case "checkout.paid":
							return {
								handle: "setActiveOnInitialCheckOut",
								data: payload,
							};
						case "checkout.payment_failed":
							return {
								handle: "setCancelledOnInitialCheckOut",
								data: payload,
							};
						case "invoice.billed":
							return {
								handle: "acknowledgeRecurringCharge",
								data: payload,
							};
						default:
							return; // invoice.failed: the mock never sends it
					}
				},
			};
		},
		routes: {
			createCheckout: createCheckout(webhookURL),
			cancelCheckout: cancelCheckout(webhookURL),
			poll: poll(webhookURL),
		},
	});
};
