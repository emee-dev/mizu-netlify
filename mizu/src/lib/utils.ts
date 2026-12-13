import { Adapter } from "../drizzle/adapter";
import { MizuPluginDBSchema } from "../drizzle/types";
import {
	MizuCustomer,
	MizuPlan,
	MizuSchema,
	MizuSubscription,
} from "../schema";
import { Endpoints, GenericEndpoint } from "./endpoint";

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
	Entitlement<string, "boolean"> | Entitlement<string, "metered">;

export interface FeatureDef<Id extends string, K extends FeatureKind> {
	readonly id: Id;
	name: string;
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

type CheckOutArgs = {
	customer: MizuCustomer;
	previousPlan?: MizuPlan;
	plan: MizuPlan;
	previousSub?: MizuSubscription;
	sub: MizuSubscription;
};

export type Handle =
	| "setActiveOnInitialCheckOut"
	| "setCancelledOnInitialCheckOut"
	| "acknowledgeRecurringCharge";

export type WebhookCallback = {
	handle: Handle;
	data?: {
		customerId?: string;
		reference?: string;
	};
};

export type InitCheckOutResult = { checkout_url?: string | null | undefined };

export type MizuPluginMethods = {
	/** Initial checkout for a freemium plan */
	onFree?: (
		args: CheckOutArgs,
	) => void | Promise<void> | Promise<InitCheckOutResult>;
	/** Handle the initial checkout request for a paid plan returning the payment url */
	onPaid(args: CheckOutArgs): Promise<InitCheckOutResult>;
	/** free -> paid */
	onUpGrade(args: CheckOutArgs): Promise<InitCheckOutResult>;
	/** paid -> free */
	onDownGrade(args: CheckOutArgs): Promise<InitCheckOutResult>;

	// Sync plans
	createPlans?(args: MizuPlan[]): void | Promise<void>;
	deletePlans?(args: MizuPlan[]): void | Promise<void>;

	// Webhook
	onWebhook(
		args: Record<string, unknown>,
	): Promise<WebhookCallback | undefined>;
};

export type MizuPlugin<
	Id extends string = string,
	TEndpoints extends Endpoints = Endpoints,
> = {
	id: Id;
	schema?: MizuPluginDBSchema;
	init(db: Adapter<any>): MizuPluginMethods | undefined;
	routes?: TEndpoints;
	route?: GenericEndpoint | null;
};

export function definePlugin<
	const Id extends string,
	TEndpoints extends Endpoints,
	TSchema extends MizuPluginDBSchema = MizuSchema,
	TAdapter extends Adapter<any> = Adapter<TSchema>,
>(def: {
	id: Id;
	schema?: TSchema;
	methods?: (db: TAdapter) => MizuPluginMethods;
	routes?: TEndpoints;
	route?: GenericEndpoint;
}): MizuPlugin<Id, TEndpoints> {
	return {
		id: def.id,
		schema: def?.schema ?? {},
		init: (db: TAdapter) =>
			def?.methods?.(
				(def?.schema
					? db.merge(def?.schema || {})
					: db) as TAdapter,
			),
		routes: (def?.routes ?? {}) as TEndpoints,
		route: def?.route ?? null,
	};
}

export type PluginId<T> = T extends MizuPlugin[] ? T[number]["id"] : never;

export type PluginRegistry = Record<string, MizuPluginMethods>;

export type PluginRouteRegistry = Record<string, GenericEndpoint>;

export function createPlugins<const P extends readonly MizuPlugin[]>(
	adapter: Adapter<any>,
	plugins?: P,
) {
	const out: Record<string, MizuPluginMethods> = {};
	if (!plugins) return {};
	let _routes: PluginRouteRegistry = {};

	for (const item of plugins) {
		if (item.route) {
			_routes[item.id] = item.route;
		} else if (item.routes) {
			for (const [routeId, endpoint] of Object.entries(
				item.routes,
			)) {
				const path = `/${item.id}/${routeId}`;
				// console.log("Path: ", path, "Route: ", endpoint.path);
				_routes[path] = { ...endpoint, path: path };
			}
		}

		const methods = item.init(adapter);

		if (!methods) continue;

		out[item.id] = methods;
	}

	return {
		pluginMethods: out as PluginRegistry,
		pluginRoutes: _routes,
	};
}

export function isFree(plan: Plan) {
	return !plan?.price || plan?.price?.amount === 0;
}

export function isPaid(plan: Plan) {
	return !isFree(plan);
}
