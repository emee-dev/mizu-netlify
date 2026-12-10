import { Adapter } from "./drizzle/adapter";
import {
	createPlugins,
	FeatureIds,
	MizuPlugin,
	Plan,
	PlanId,
	PluginId,
} from "./lib/utils";

type Fallback<T, Default extends string = string> = [T] extends [never]
	? Default
	: T;

export interface Mizu {
	handler: (...args: any[]) => unknown;
	_: {
		database: Adapter<any> | null;
		products: Plan[];
		plugins: MizuPlugin[];
	};
	[key: string]: unknown;
}

interface MizuOptions<TPlans extends Plan[], TPlugins extends MizuPlugin[]> {
	database: Adapter<any>;
	plans: TPlans;
	plugins?: TPlugins;
}

export function createMizu<
	TPlans extends Plan[],
	TPlugins extends MizuPlugin[],
	TOptions extends MizuOptions<TPlans, TPlugins>,
>(opts: TOptions) {
	const plugins = createPlugins(opts.database, opts.plugins);

	const api = {
		subscribe(args: {
			provider: Fallback<PluginId<TOptions["plugins"]>>;
			planId: PlanId<TOptions["plans"]>;
		}) {},
		check(args: {
			customerId: string;
			featureId: FeatureIds<TOptions["plans"]>;
		}) {},
		report(args: {
			customerId: string;
			amount: number;
			featureId: FeatureIds<TOptions["plans"]>;
		}) {},
		upsertCustomer(args: { name: string; email: string }) {},
		getCustomer(args: { customerId: string }) {},
	};

	return {
		...api,
		_: {
			database: opts?.database ?? null,
			plugins: opts?.plugins ?? [],
			products: opts?.plans ?? [],
		} satisfies Mizu["_"],
		handler() {},
	};
}
