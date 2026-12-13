import z from "zod";
import type { Adapter } from "../drizzle/adapter";
import type { MizuPluginDBSchema } from "../drizzle/types";
import { PluginRegistry } from "../lib/utils";
import type { MizuSchema } from "../schema";

const json = (
	data: unknown,
	opts: { status?: number; headers?: HeadersInit } = { status: 200 },
) =>
	new Response(JSON.stringify(data), {
		status: opts.status,
		headers: {
			"content-type": "application/json",
			...(opts.headers as object),
		},
	});

export type HttpMethod = "GET" | "POST";

export type Method<
	TInput = unknown,
	T extends MizuPluginDBSchema = MizuSchema,
> = {
	method: HttpMethod;
	cloneRequest?: boolean;
	input?: TInput;
	schema?: T;
};

export type MizuContext<T extends MizuPluginDBSchema = MizuSchema> = {
	adapter: Adapter<T>;
	plugins: PluginRegistry;
};

export type Context<TInput, T extends Record<string, unknown> = MizuContext> = {
	body: TInput;
	context: T;
	/** Only present when called through `handler` */
	request?: Request;
	params: Record<string, string>;
	query: Record<string, string>;
	json: typeof json;
};

export type Handler<T extends Record<string, unknown> = MizuContext> = (
	ctx: Context<T>,
) => unknown;

export type GenericEndpoint<
	P extends string = string,
	TInput = z.ZodObject<any, any>,
	TOutput = any,
> = {
	path: P;
	method: HttpMethod;
	cloneRequest: boolean;
	fn: (ctx: Context<any>) => TOutput;
	$input?: TInput;
};

export type Endpoints = Record<string, GenericEndpoint>;

export type DirectInput<
	T extends Record<string, unknown> = Record<string, unknown>,
> = {
	body?: T;
	params?: Record<string, string>;
	query?: Record<string, string>;
};

export type Fallback<T> =
	T extends z.ZodObject<any, any> ? z.infer<T> : Record<string, unknown>;

export type Api<T extends Endpoints> = {
	[K in keyof T]: (
		input?: DirectInput<Fallback<T[K]["$input"]>>,
	) => Promise<Awaited<ReturnType<T[K]["fn"]>>>;
};

export type FallbackCtx<T> = T extends { schema: any }
	? MizuContext<T["schema"]>
	: MizuContext;

export function createMizuEndpoint<
	TOutput = unknown,
	TInput extends z.ZodObject<any, any> = z.ZodObject,
	TPath extends string = string,
	TMethod extends Method<TInput> = Method<TInput>,
	TFallback extends Fallback<TMethod["input"]> = Fallback<TInput>,
>(
	path: TPath,
	options: TMethod,
	fn: (ctx: Context<TFallback, FallbackCtx<TMethod>>) => TOutput,
): GenericEndpoint<TPath, TInput, TOutput> {
	return {
		path,
		method: options.method,
		cloneRequest: options.cloneRequest ?? false,
		fn: fn as (ctx: Context<TFallback, any>) => TOutput,
	};
}

const normalize = (p: string) =>
	("/" + p).replace(/\/+/g, "/").replace(/(.)\/$/, "$1");

function compilePath(path: string) {
	const names: string[] = [];
	const pattern = normalize(path)
		.split("/")
		.map((seg) => {
			if (seg.startsWith(":")) {
				names.push(seg.slice(1));
				return "([^/]+)";
			}
			return seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		})
		.join("/");
	const re = new RegExp(`^${pattern}$`);
	return (pathname: string): Record<string, string> | null => {
		const m = re.exec(normalize(pathname));
		if (!m) return null;
		const params: Record<string, string> = {};
		names.forEach(
			(n, i) => (params[n] = decodeURIComponent(m[i + 1]!)),
		);
		return params;
	};
}

async function parseBody(req: Request): Promise<Record<string, unknown>> {
	if (req.method === "GET" || req.method === "HEAD") return {};
	const type = req.headers.get("content-type") ?? "";
	try {
		if (type.includes("application/json")) {
			const data: unknown = await req.json();
			return data && typeof data === "object"
				? (data as Record<string, unknown>)
				: { data };
		}
		if (type.includes("application/x-www-form-urlencoded")) {
			return Object.fromEntries(
				new URLSearchParams(await req.text()),
			);
		}
		if (type.includes("multipart/form-data")) {
			return Object.fromEntries((await req.formData()).entries());
		}
	} catch {
		throw new HttpError(400, "Invalid request body");
	}
	return {};
}

export class HttpError extends Error {
	constructor(
		public status: number,
		message: string,
	) {
		super(message);
	}
}

function toResponse(result: unknown): Response {
	if (result instanceof Response) return result;
	if (result === undefined) return new Response(null, { status: 204 });
	return json(result);
}

export type RouterOptions = {
	/** Return a Response to override the default error response */
	onError?: (
		error: unknown,
		request: Request,
	) => Response | void | Promise<Response | void>;
};

type DynamicRoute = {
	endpoint: GenericEndpoint;
	match: ReturnType<typeof compilePath>;
};

const segmentCount = (path: string) => path.split("/").length;

function defaultOnError(err: unknown): Response {
	console.error(err);
	if (err instanceof HttpError) {
		return json({ error: err.message }, { status: err.status });
	}
	return json({ error: "Internal Server Error" }, { status: 500 });
}

export const router = <T extends Endpoints>(
	args: T,
	ctx: MizuContext,
	options: RouterOptions = {},
) => {
	const api = {} as Api<T>;
	const staticRoutes = new Map<string, Map<string, GenericEndpoint>>();
	const dynamicRoutes = new Map<number, DynamicRoute[]>();

	for (const key of Object.keys(args) as (keyof T)[]) {
		const endpoint = args[key]!;

		api[key] = (async (input: DirectInput = {}) =>
			endpoint.fn({
				body: input.body ?? {},
				params: input.params ?? {},
				query: input.query ?? {},
				context: ctx,
				json,
			})) as Api<T>[typeof key];

		const path = normalize(endpoint.path);

		if (path.includes("/:")) {
			const count = segmentCount(path);
			const bucket = dynamicRoutes.get(count) ?? [];
			bucket.push({ endpoint, match: compilePath(path) });
			dynamicRoutes.set(count, bucket);
		} else {
			const methods =
				staticRoutes.get(path) ??
				new Map<string, GenericEndpoint>();
			if (methods.has(endpoint.method)) {
				throw new Error(
					`Duplicate route: ${endpoint.method} ${path}`,
				);
			}
			methods.set(endpoint.method, endpoint);
			staticRoutes.set(path, methods);
		}
	}

	const resolve = (pathname: string, method: string) => {
		const methods = staticRoutes.get(pathname);
		const exact = methods?.get(method);
		if (exact) return { endpoint: exact, params: {}, allowed: [] };

		const allowed = new Set<string>(methods?.keys());

		for (const route of dynamicRoutes.get(segmentCount(pathname)) ??
			[]) {
			const params = route.match(pathname);
			if (!params) continue;
			if (route.endpoint.method === method) {
				return {
					endpoint: route.endpoint,
					params,
					allowed: [],
				};
			}
			allowed.add(route.endpoint.method);
		}

		return { endpoint: undefined, params: {}, allowed: [...allowed] };
	};

	const stripPrefix = (pathname: string, prefix: string) => {
		const path = normalize(pathname);
		const base = normalize(prefix);
		if (base === "/") return path;
		if (path === base) return "/";
		return path.startsWith(`${base}/`) ? path.slice(base.length) : null;
	};

	const handler = async (
		req: Request,
		prefix: string = "/",
	): Promise<Response> => {
		try {
			const url = new URL(req.url);
			const pathname = stripPrefix(url.pathname, prefix);
			if (pathname === null) {
				return json({ error: "Not Found" }, { status: 404 });
			}

			const { endpoint, params, allowed } = resolve(
				pathname,
				req.method,
			);

			if (!endpoint) {
				return allowed.length
					? json(
							{ error: "Method Not Allowed" },
							{
								status: 405,
								headers: {
									allow: allowed.join(", "),
								},
							},
						)
					: json({ error: "Not Found" }, { status: 404 });
			}

			const body = await parseBody(
				endpoint.cloneRequest ? req.clone() : req,
			);

			return toResponse(
				await endpoint.fn({
					body,
					params,
					query: Object.fromEntries(url.searchParams),
					context: ctx,
					request: req,
					json,
				}),
			);
		} catch (err) {
			try {
				return (
					(await options.onError?.(err, req)) ??
					defaultOnError(err)
				);
			} catch (onErrorFailure) {
				console.error(onErrorFailure);
				return defaultOnError(err);
			}
		}
	};

	return { api, handler };
};
