import { kebabCase } from "change-case";
import { Fallback, GenericEndpoint, HttpMethod } from "../lib/endpoint";
import { MizuPlugin } from "../lib/utils";
import {
	ClientOptions,
	createFetch,
	FetchOptions,
	MizuFetch,
} from "../lib/fetch";

export type MizuClientPlugin = {
	id: string;
	version?: string;
	$InferServerPlugin?: unknown;
	pathMethods?: Record<string, HttpMethod>;
	getActions?: (
		$fetch: MizuFetch,
	) => Record<string, (...args: any[]) => unknown>;
};

type EndpointCall<E> =
	E extends GenericEndpoint<string, infer TInput, infer TOutput>
		? (
				...args: [input?: Fallback<TInput>]
			) => Promise<Exclude<Awaited<TOutput>, Response>>
		: never;

type InferredRoutes<R> = {
	[K in keyof R]: EndpointCall<R[K]>;
};

type Inferred<P extends MizuClientPlugin> = P extends {
	$InferServerPlugin?: infer S;
}
	? S extends MizuPlugin
		? InferredRoutes<NonNullable<S["routes"]>>
		: {}
	: {};

type Actions<P> = P extends { getActions: (...args: any[]) => infer A }
	? A
	: {};

/** Explicit actions win over inferred ones */
export type MizuClient<P extends MizuClientPlugin[]> = {
	[X in P[number] as X["id"]]: Actions<X> &
		Omit<Inferred<X>, keyof Actions<X>>;
};

type ServerOnly = "api" | "_" | "handler" | "$infer";

type InferStaticRoutes<T> = {
	[K in keyof T as K extends ServerOnly ? never : K]: T[K] extends (
		...args: infer A
	) => infer R
		? (...args: [...A, options?: FetchOptions]) => R
		: never;
};

const staticRoutes: Record<string, HttpMethod> = {
	"/subscribe": "POST",
	"/check": "POST",
	"/report": "POST",
	"/get-customer": "POST",
	"/upsert-customer": "POST",
};

export function createMizuClient<TServer = {}>() {
	return <P extends MizuClientPlugin[]>(options: ClientOptions<P>) => {
		const $fetch = createFetch(options);
		const namespaces: Record<string, unknown> = {};

		const createCaller =
			(path: string, defaultMethod?: HttpMethod) =>
			(
				input?: Record<string, unknown>,
				init: FetchOptions = {},
			) => {
				const method =
					init.method ??
					defaultMethod ??
					(input === undefined ? "GET" : "POST");

				return $fetch(path, {
					...init,
					method,
					...(method === "GET"
						? { query: input }
						: { body: input }),
				});
			};

		for (const plugin of options.plugins) {
			if (Object.hasOwn(namespaces, plugin.id)) {
				throw new Error(`Duplicate plugin id: ${plugin.id}`);
			}
			if (Object.hasOwn(staticRoutes, `/${kebabCase(plugin.id)}`)) {
				throw new Error(`Plugin id is reserved: ${plugin.id}`);
			}
			const actions = plugin.getActions?.($fetch) ?? {};

			namespaces[plugin.id] = new Proxy(actions, {
				get(target, prop) {
					// "then" guard keeps the namespace from looking like a promise
					if (typeof prop !== "string" || prop === "then")
						return undefined;
					if (Object.hasOwn(target, prop))
						return target[prop];

					const path = `/${plugin.id}/${kebabCase(prop)}`;
					return createCaller(
						path,
						plugin.pathMethods?.[path],
					);
				},
			});
		}

		const client = new Proxy(namespaces, {
			get(target, prop) {
				if (typeof prop !== "string" || prop === "then")
					return undefined;

				// plugin namespaces first, then the core routes
				if (Object.hasOwn(target, prop)) return target[prop];

				const path = `/${kebabCase(prop)}`;
				return Object.hasOwn(staticRoutes, path)
					? createCaller(path, staticRoutes[path])
					: undefined;
			},
		});

		return client as MizuClient<P> & InferStaticRoutes<TServer>;
	};
}
