import { Adapter } from "./drizzle/adapter";
import { jsonSerde } from "./drizzle/serde";
import { Insert, MizuPluginDBSchema, Row } from "./drizzle/types";
import { Entitlement, Plan } from "./lib/plans";

export type BooleanFeature = Entitlement<string, "boolean">;
export type MeteredFeature = Entitlement<string, "metered">;

export type AnyFeature = BooleanFeature | MeteredFeature;

export type NewBoolFeature = { id: string; type: "boolean" };
export type NewMeteredFeature = {
	id: string;
	type: "metered";
	limit: number | "unlimited";
	balance: number;
};

export type AnyEntitlement = NewBoolFeature | NewMeteredFeature;

export const baseSchema = {
	mizu_customers: {
		fields: {
			internalId: {
				type: "string",
				required: true,
				defaultValue: () => crypto.randomUUID(),
			},
			name: { type: "string", required: true },
			email: { type: "string", required: true },
			externalId: { type: "string", required: false },
		},
	},
	mizu_plans: {
		fields: {
			internalId: {
				type: "string",
				required: true,
				defaultValue: () => crypto.randomUUID(),
			},
			id: { type: "string", required: true },
			name: { type: "string", required: true },
			amount: { type: "number", required: false },
			interval: { type: "string", required: false },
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
	mizu_entitlements: {
		fields: {
			internalId: {
				type: "string",
				required: true,
				defaultValue: () => crypto.randomUUID(),
			},
			planId: { type: "string", required: true, unique: true },
			planInternalId: {
				type: "string",
				required: true,
				unique: true,
			},
			customerId: { type: "string", required: true },
			features: {
				type: "string",
				required: true,
				defaultValue: () => JSON.stringify([]),
				serde: jsonSerde<AnyEntitlement[]>(),
			},
		},
	},
	mizu_subscriptions: {
		fields: {
			internalId: {
				type: "string",
				required: true,
				defaultValue: () => crypto.randomUUID(),
			},
			planInternalId: { type: "string", required: true },
			planId: { type: "string", required: true },
			customerId: { type: "string", required: true, unique: false },
			reference: { type: "string", required: true, unique: true },
			status: { type: "string", required: true },
			periodStart: { type: "string", required: true },
			periodEnd: { type: "string", required: true },
		},
	},
} satisfies MizuPluginDBSchema;

export type MizuSchema = typeof baseSchema;
export type Database = Adapter<MizuSchema>;

export type MizuPlan = Row<MizuSchema["mizu_plans"]>;
export type MizuCustomer = Row<MizuSchema["mizu_customers"]>;
export type MizuSubscription = Row<MizuSchema["mizu_subscriptions"]>;

export type NewSubscription = Insert<MizuSchema["mizu_subscriptions"]>;
export type NewCustomer = Insert<MizuSchema["mizu_customers"]>;

export function fromAnyFeatureToEntitlements(
	data: AnyFeature[],
): AnyEntitlement[] {
	return data.map((item) => {
		if (item.type === "boolean") {
			return {
				id: item.id,
				type: item.type,
			} satisfies NewBoolFeature;
		}

		return {
			id: item.id,
			type: item.type,
			balance: item.limit === "unlimited" ? 0 : item.limit,
			limit: item.limit,
		} satisfies NewMeteredFeature;
	});
}

export type Hashed<T> = T & { hash: string };

export function toMizuPlans(
	data: Hashed<Plan>[],
	version: number = 1,
): Omit<MizuPlan, "internalId">[] {
	return data.map((item) => {
		return {
			id: item.id,
			name: item.name,
			hash: item.hash,
			amount: item.price?.amount ?? null,
			interval: item.price?.interval ?? null,
			version,
			includes: (item.includes ?? []) as AnyFeature[],
		};
	});
}
