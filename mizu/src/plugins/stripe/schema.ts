import { mergeSchema } from "../../drizzle/merge";
import { MizuPluginDBSchema } from "../../drizzle/types";

const id = {
	type: "string",
	required: true,
	defaultValue: () => crypto.randomUUID(),
} as const;

const baseSchema = {
	stripe_sessions: {
		fields: {
			internalId: id,
			reference: { type: "string", required: true },
			customerId: { type: "string", required: false }, // known at checkout
			status: { type: "string", required: true }, // pending | active | cancelled
			stripeProductInternalId: { type: "string", required: true },
			interval: { type: "string", required: true },
			periodStart: { type: "string", required: false }, // ISO
			periodEnd: { type: "string", required: false }, // ISO
			createdAt: { type: "date", required: true },
		},
	},
	// One row per session: "what must be sent next, and when"
	stripe_tasks: {
		fields: {
			internalId: id,
			subscriptionId: { type: "string", required: true },
			interval: { type: "string", required: true },
			status: { type: "string", required: true }, // scheduled | processing | done | cancelled
			event: { type: "string", required: true }, // next webhook event to send
			anchorAt: { type: "date", required: true }, // start of the first period
			cycle: { type: "number", required: true },
			nextRunAt: { type: "date", required: true },
			lockedAt: { type: "date", required: false },
			attempts: { type: "number", required: true },
			lastBilledAt: { type: "date", required: false },
			cancelledAt: { type: "date", required: false },
		},
	},
	stripe_products: {
		fields: {
			internalId: id,
			id: { type: "string", required: true },
			name: { type: "string", required: false },
			interval: { type: "string", required: true },
			amount: { type: "number", required: true },
			mizuInternalId: { type: "string", required: true },
		},
	},
} satisfies MizuPluginDBSchema;

export const getSchema = () => mergeSchema(baseSchema);
