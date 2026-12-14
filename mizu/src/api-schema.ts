import z from "zod/v4";
import { MizuPlan } from "./schema";

export const SubscribeInbound = z.object({
	customerId: z.string(),
	planId: z.string(),
	provider: z.string(),
});

export const SubscribeOutbound = z.object({
	checkout_url: z.optional(z.union([z.string(), z.null(), z.undefined()])),
});

export interface SubscribeParams<TProvider, TPlanId>
	extends Omit<z.infer<typeof SubscribeInbound>, "planId" | "provider"> {
	provider: TProvider;
	planId: TPlanId;
}

export type SubscribeResult = z.infer<typeof SubscribeOutbound> | null;

export const CheckInbound = z.object({
	customerId: z.string(),
	featureId: z.string(),
});

export const CheckOutbound = z.object({
	allowed: z.boolean(),

	// Metered result
	limit: z.union([z.number(), z.literal("unlimited")]),
	balance: z.number(),
	unlimited: z.boolean(),
});

// export interface CheckParams extends z.infer<typeof CheckInbound> {}
export interface CheckParams<TFeatureId extends string = string>
	extends Omit<z.infer<typeof CheckInbound>, "featureId"> {
	featureId: TFeatureId;
}
export interface CheckResult extends z.infer<typeof CheckOutbound> {}

export const ReportInbound = z.object({
	customerId: z.string(),
	featureId: z.string(),
	amount: z.number(),
});

export const ReportOutbound = z.object({
	success: z.boolean(),

	// Metered result
	limit: z.union([z.number(), z.literal("unlimited")]),
	balance: z.number(),
	unlimited: z.boolean(),
});

export interface ReportParams<TFeatureId extends string = string>
	extends Omit<z.infer<typeof ReportInbound>, "featureId"> {
	featureId: TFeatureId;
}
export interface ReportResult extends z.infer<typeof ReportOutbound> {}

export const GetCustomerInbound = z.object({
	customerId: z.string(),
});

export const GetCustomerOutbound = z.object({
	customer: z.nullable(
		z.object({
			internalId: z.string(),
			name: z.string(),
			email: z.string(),
		}),
	),
	subscription: z.nullable(
		z.object({
			internalId: z.string(),
			planInternalId: z.string(),
			planId: z.string(),
			customerId: z.string(),
			reference: z.string(),
			status: z.string(),
			periodStart: z.string(),
			periodEnd: z.string(),
		}),
	),
	plan: z.nullable(
		z.object({
			internalId: z.string(),
			id: z.string(),
			name: z.string(),
			amount: z.nullable(z.number()),
			interval: z.nullable(z.string()),
			includes: z.array(z.any()),
			version: z.number(),
			hash: z.string(),
		}),
	),
});

export interface GetCustomerParams extends z.infer<typeof GetCustomerInbound> {}
export interface GetCustomerResult
	extends z.infer<typeof GetCustomerOutbound> {}

export const UpsertCustomerInbound = z.object({
	name: z.string().optional(),
	externalId: z.string().max(60).optional(),
	email: z.email().max(60),
});

export const UpsertCustomerOutbound = z.nullable(
	z.object({
		internalId: z.string(),
		name: z.string(),
		email: z.string(),
	}),
);

export interface UpsertCustomerParams
	extends z.infer<typeof UpsertCustomerInbound> {}
export type UpsertCustomerResult = z.infer<typeof UpsertCustomerOutbound>;

export type Kind = "new" | "same" | "upgrade" | "downgrade" | null;

export function classify(previousPlan: MizuPlan | null, plan: MizuPlan): Kind {
	if (!previousPlan) return "new";
	if (previousPlan?.id === plan?.id) return "same";

	const oldAmount = previousPlan?.amount ?? 0;
	const newAmount = plan?.amount ?? 0;

	if (newAmount > oldAmount) return "upgrade";
	if (newAmount < oldAmount) return "downgrade";
	return null;
}
