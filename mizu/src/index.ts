import * as baseRoutes from "./api";
import {
	CheckParams,
	CheckResult,
	GetCustomerParams,
	GetCustomerResult,
	ReportParams,
	ReportResult,
	SubscribeParams,
	SubscribeResult,
	UpsertCustomerParams,
	UpsertCustomerResult,
} from "./api-schema";
import { Adapter } from "./drizzle/adapter";
import { Api, GenericEndpoint, router } from "./lib/endpoint";
import { MizuPlugin, MizuPluginMethods, PluginId } from "./lib/utils";
import {
	FeatureIds,
	InferBoolean,
	InferMetered,
	Plan,
	PlanId,
} from "./lib/plans";

type Fallback<T, Default extends string = string> = [T] extends [never]
	? Default
	: T;

export interface Mizu {
	handler: (...args: any[]) => unknown;
	_: {
		database: Adapter<any> | null;
		products: Plan[];
		plugins: MizuPlugin[];
		pluginsRegistry: Record<string, MizuPluginMethods>;
	};
	[key: string]: unknown;
}

interface MizuOptions<TPlans extends Plan[], TPlugins extends MizuPlugin[]> {
	database: Adapter<any>;
	plans: TPlans;
	plugins?: TPlugins;
}

type PluginApi<P extends MizuPlugin[]> = {
	[X in P[number] as X["id"]]: Api<NonNullable<X["routes"]>>;
};

export function createMizu<
	TPlans extends Plan[],
	TPlugins extends MizuPlugin[],
	TOptions extends MizuOptions<TPlans, TPlugins>,
>(opts: TOptions) {
	const pluginRegistry = {} as Record<string, MizuPluginMethods>;

	const flat: Record<string, GenericEndpoint> = {
		...baseRoutes,
	};

	const seen = new Set<string>();

	let baseAdapter = opts.database;

	for (const plugin of opts.plugins ?? []) {
		if (seen.has(plugin.id)) {
			throw new Error(`Duplicate plugin id: ${plugin.id}`);
		}
		seen.add(plugin.id);

		for (const [name, endpoint] of Object.entries(
			plugin.routes ?? {},
		)) {
			if (!endpoint.path.startsWith(`/${plugin.id}/`)) {
				throw new Error(
					`${endpoint.path} must start with /${plugin.id}/`,
				);
			}
			flat[`${plugin.id}.${name}`] = endpoint;
		}

		const pluginSchema = plugin.schema;

		if (pluginSchema) {
			baseAdapter = baseAdapter.merge(pluginSchema);
		}

		// const methods = plugin.init(opts.database);
		const methods = plugin.init(baseAdapter);

		if (!methods) continue;

		pluginRegistry[plugin.id] = methods;
	}

	const context = {
		// adapter: opts?.database,
		adapter: baseAdapter,
		plugins: pluginRegistry,
	};

	const { api, handler } = router(flat, context);

	const nested = Object.fromEntries(
		(opts.plugins ?? []).map((plugin) => [
			plugin.id,
			Object.fromEntries(
				Object.keys(plugin.routes ?? {}).map((name) => [
					name,
					api[`${plugin.id}.${name}`],
				]),
			),
		]),
	) as PluginApi<NonNullable<TOptions["plugins"]>>;

	const staticRoutes = {
		subscribe(
			args: SubscribeParams<
				Fallback<PluginId<TOptions["plugins"]>>,
				PlanId<TOptions["plans"]>
			>,
		) {
			return api.subscribe({
				body: args as any,
			}) as Promise<SubscribeResult>;
		},

		check(args: CheckParams<FeatureIds<TOptions["plans"]>>) {
			return api.check({
				body: args as any,
			}) as Promise<CheckResult>;
		},

		report(args: ReportParams<FeatureIds<TOptions["plans"]>>) {
			return api.report({
				body: args as any,
			}) as Promise<ReportResult>;
		},

		getCustomer(args: GetCustomerParams) {
			return api.getCustomer({
				body: args,
			}) as Promise<GetCustomerResult>;
		},

		upsertCustomer(args: UpsertCustomerParams) {
			return api.upsertCustomer({
				body: args,
			}) as Promise<UpsertCustomerResult>;
		},
	};

	return {
		...staticRoutes,
		api: nested,
		$infer: {
			boolean: "" as InferBoolean<TOptions["plans"]>,
			metered: "" as InferMetered<TOptions["plans"]>,
			planIDs: "" as PlanId<TOptions["plans"]>,
			featureIDs: "" as FeatureIds<TOptions["plans"]>,
		},
		_: {
			database: opts?.database ?? null,
			plugins: opts?.plugins ?? [],
			pluginsRegistry: pluginRegistry ?? {},
			products: opts?.plans ?? [],
		} satisfies Mizu["_"],
		handler,
	};
}
