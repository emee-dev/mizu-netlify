import { Adapter } from "../drizzle/adapter";
import { MizuPluginDBSchema } from "../drizzle/types";
import { hashPlan } from "./hash";

export type Limit = number | "unlimited";
export type FeatureKind = "boolean" | "metered";

export type Result<T, E = Error> =
	| { ok: true; value: T; error?: never }
	| { ok: false; value?: never; error: E };

export interface Entitlement<
	Id extends string = string,
	K extends FeatureKind = FeatureKind,
> {
	readonly id: Id;
	readonly type: K;
	readonly name?: string;
	readonly limit: K extends "boolean" ? "unlimited" : Limit;
}

export type AnyEntitlement =
	| Entitlement<string, "boolean">
	| Entitlement<string, "metered">;

export interface FeatureDef<Id extends string, K extends FeatureKind> {
	readonly id: Id;
	readonly name: string;
	readonly type: K;
}

export interface Feature<Id extends string, K extends FeatureKind> {
	(
		...args: K extends "metered" ? [opts?: { limit?: Limit }] : []
	): Entitlement<Id, K>;
	readonly def: FeatureDef<Id, K>;
}

export function feature<const Id extends string, const K extends FeatureKind>(
	def: FeatureDef<Id, K>,
): Feature<Id, K> {
	const make = (opts?: { limit?: Limit }) => ({
		id: def.id,
		name: def.name,
		type: def.type,
		limit:
			def.type === "metered"
				? (opts?.limit ?? "unlimited")
				: "unlimited",
	});
	return Object.assign(make, { def }) as unknown as Feature<Id, K>;
}

export interface Plan<
	Id extends string = string,
	I extends readonly AnyEntitlement[] = readonly AnyEntitlement[],
> {
	id: Id;
	name: string;
	price?: { amount: number; interval: "month" | "year" };
	includes: I;
}

export function plan<
	const Id extends string,
	const I extends readonly AnyEntitlement[],
>(p: Omit<Plan<Id, I>, "includes"> & { includes: [...I] }): Plan<Id, I> {
	return p;
}

type InferFeature<T> = T extends Entitlement<infer TId, any>[] ? TId : never;

export type FeatureIds<T> = T extends Plan<any, infer TFeatures>[]
	? InferFeature<TFeatures>
	: never;

export type PlanId<P extends Plan[]> = P[number]["id"];

type CheckOutArgs = { previousSub: any; sub: any; customer: any };

export type MizuPluginMethods = {
	checkOut: {
		/** Initial checkout for a freemium plan */
		onFree(args: CheckOutArgs): any;
		/** Initial checkout for a paid plan */
		onPaid(args: CheckOutArgs): any;
		/** free -> paid */
		onUpGrade(args: CheckOutArgs): any;
		/** paid -> free */
		onDownGrade(args: CheckOutArgs): any;
	};
	sync?: {
		createPlans(): any;
		deletePlans(): any;
	};
};

export type MizuPlugin<Id extends string = string> = {
	id: Id;
	schema?: MizuPluginDBSchema;
	merge(db: Adapter<any>): MizuPluginMethods;
};

export function definePlugin<const Id extends string>(def: {
	id: Id;
	schema?: MizuPluginDBSchema;
	methods(db: Adapter<any>): MizuPluginMethods;
}): MizuPlugin<Id> {
	return {
		id: def.id,
		schema: def.schema ?? {},
		merge: (db) =>
			def.methods(def.schema ? db.merge(def?.schema || {}) : db),
	};
}

export type PluginId<T> = T extends MizuPlugin[] ? T[number]["id"] : never;

type PluginRegistry<P extends readonly MizuPlugin[]> = {
	[K in P[number] as K["id"]]: MizuPluginMethods;
};

export function createPlugins<const P extends readonly MizuPlugin[]>(
	adapter: Adapter<any>,
	plugins?: P,
) {
	const out: Record<string, MizuPluginMethods> = {};
	if (!plugins) return out;

	for (const item of plugins) {
		out[item.id] = item.merge(adapter); // each plugin merges its own schema
	}
	return out as PluginRegistry<P>;
}
