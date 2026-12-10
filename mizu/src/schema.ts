import { Adapter } from "./drizzle/adapter";
import { jsonSerde } from "./drizzle/serde";
import { MizuPluginDBSchema, Row } from "./drizzle/types";
import { Entitlement } from "./lib/utils";

export type BooleanFeature = Entitlement<string, "boolean">;
export type MeteredFeature = Entitlement<string, "metered">;

export type AnyFeature = BooleanFeature | MeteredFeature;

export type WithEntitlement<T> = T & { balance: number };

export type AnyEntitlement = BooleanFeature | WithEntitlement<MeteredFeature>;

export const baseSchema = {
	customers: {
		fields: {
			internalId: {
				type: "string",
				required: true,
				defaultValue: () => crypto.randomUUID(),
			},
			name: { type: "string", required: true },
			email: { type: "string", required: true },
		},
	},
	plans: {
		fields: {
			internalId: {
				type: "string",
				required: true,
				defaultValue: () => crypto.randomUUID(),
			},
			id: { type: "string", required: true },
			name: { type: "string", required: true },
			amount: { type: "string", required: false },
			// Plans entitlements
			includes: {
				type: "string",
				required: true,
				defaultValue: () => JSON.stringify([]),
				serde: jsonSerde<AnyFeature[]>(),
			},
			version: {
				type: "number",
				required: true,
				defaultValue: () => 1,
			},
			hash: { type: "string", required: true, unique: true },
		},
	},

	entitlements: {
		fields: {
			internalId: {
				type: "string",
				required: true,
				defaultValue: () => crypto.randomUUID(),
			},
			planId: { type: "string", required: true, unique: true },
			customerId: { type: "string", required: true },
			features: {
				type: "string",
				required: true,
				defaultValue: () => JSON.stringify([]),
				serde: jsonSerde<AnyEntitlement[]>(),
			},
		},
	},
	subscriptions: {
		fields: {
			internalId: {
				type: "string",
				required: true,
				defaultValue: () => crypto.randomUUID(),
			},
			planId: { type: "string", required: true },
			customerId: { type: "string", required: true, unique: true },
			status: { type: "string", required: true },
			periodStart: { type: "string", required: true },
			periodEnd: { type: "string", required: true },
		},
	},
} satisfies MizuPluginDBSchema;

export type MizuSchema = typeof baseSchema;
export type Database = Adapter<MizuSchema>;

export type Plans = Row<MizuSchema["plans"]>;
