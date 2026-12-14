export type Limit = number | "unlimited";
export type FeatureKind = "boolean" | "metered";

export interface Entitlement<
	Id extends string = string,
	K extends FeatureKind = FeatureKind,
> {
	readonly id: Id;
	readonly type: K;
	readonly name?: string;
	readonly limit: K extends "boolean" ? "unlimited" : Limit;
}

export type BooleanEntitlement = Entitlement<string, "boolean">;
export type MeteredEntitlement = Entitlement<string, "metered">;

export type AnyEntitlement = BooleanEntitlement | MeteredEntitlement;

export interface FeatureDef<Id extends string, K extends FeatureKind> {
	readonly id: Id;
	name: string;
	readonly type: K;
}

export interface Feature<Id extends string, K extends FeatureKind> {
	(
		...args: K extends "metered" ? [opts?: { limit: Limit }] : []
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
		limit: def.type === "metered" ? opts?.limit : undefined,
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

export type FeatureIds<T extends readonly Plan[]> =
	T[number]["includes"][number]["id"];

export type PlanId<P extends readonly Plan[]> = P[number]["id"];

export type InferBoolean<T extends readonly Plan[]> = Extract<
	T[number]["includes"][number],
	BooleanEntitlement
>["id"];

export type InferMetered<T extends readonly Plan[]> = Extract<
	T[number]["includes"][number],
	MeteredEntitlement
>["id"];
