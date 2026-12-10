import { Database } from "../schema";

export type Method = { method: "GET" | "POST"; cloneRequest?: boolean };

export type MizuContext = { adapter: Database };

export type Context<T extends Record<string, unknown> = MizuContext> = {
	body: Record<string, unknown>;
	context: T;
	/** Only present when called through `handler` */
	request?: Request;
	params: Record<string, string>;
	query: Record<string, string>;
};

export type Handler<T extends Record<string, unknown> = MizuContext> = (
	ctx: Context<T>,
) => Promise<void | Response | unknown> | void | Response | unknown;

export type GenericEndpoint = {
	path: string;
	method: string;
	cloneRequest: boolean;
	fn: Handler<any>;
};

export type Endpoints = Record<string, GenericEndpoint>;

export type GenericContext = Record<string, unknown>;

export type DirectInput = {
	body?: Record<string, unknown>;
	params?: Record<string, string>;
	query?: Record<string, string>;
};

export type Api<T extends Endpoints> = {
	[K in keyof T]: (
		input?: DirectInput,
	) => Promise<Awaited<ReturnType<T[K]["fn"]>>>;
};

export function createMizuEndpoint<
	T extends Record<string, unknown> = MizuContext,
>(path: string, method: Method, fn: Handler<T>): GenericEndpoint {
	return {
		path,
		method: method.method,
		cloneRequest: method.cloneRequest ?? false,
		fn: fn as Handler<any>,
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
		names.forEach((n, i) => (params[n] = decodeURIComponent(m[i + 1])));
		return params;
	};
}

async function parseBody(req: Request): Promise<Record<string, unknown>> {
	if (req.method === "GET" || req.method === "HEAD") return {};
	const type = req.headers.get("content-type") ?? "";
	try {
		if (type.includes("application/json")) {
			const data = await req.json();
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

class HttpError extends Error {
	constructor(
		public status: number,
		message: string,
	) {
		super(message);
	}
}

const json = (data: unknown, status = 200, headers?: HeadersInit) =>
	new Response(JSON.stringify(data), {
		status,
		headers: {
			"content-type": "application/json",
			...(headers as object),
		},
	});

function toResponse(result: unknown): Response {
	if (result instanceof Response) return result;
	if (result === undefined) return new Response(null, { status: 204 });
	return json(result);
}

export const router = <T extends Endpoints>(
	args: T,
	routerCtx?: { base?: string },
	ctx: GenericContext = {},
) => {
	const base = routerCtx?.base ? normalize(routerCtx.base) : "";

	const api = {} as Api<T>;
	for (const key of Object.keys(args) as (keyof T)[]) {
		const endpoint = args[key];
		api[key] = (async (input: DirectInput = {}) =>
			endpoint.fn({
				body: input.body ?? {},
				params: input.params ?? {},
				query: input.query ?? {},
				context: ctx,
			})) as Api<T>[typeof key];
	}

	// Pre-compile routes for HTTP dispatch
	const routes = Object.values(args).map((e) => ({
		endpoint: e,
		match: compilePath(base + normalize(e.path)),
	}));

	const handler = async (req: Request): Promise<Response> => {
		try {
			const url = new URL(req.url);
			let pathMatched = false;

			for (const { endpoint, match } of routes) {
				const params = match(url.pathname);
				if (!params) continue;
				pathMatched = true;
				if (endpoint.method !== req.method) continue;

				// cloneRequest: parse the body from a clone so the handler gets an unread request.
				const body = await parseBody(
					endpoint.cloneRequest ? req.clone() : req,
				);

				const result = await endpoint.fn({
					body,
					params,
					query: Object.fromEntries(url.searchParams),
					context: ctx,
					request: req,
				});
				return toResponse(result);
			}

			return pathMatched
				? json({ error: "Method Not Allowed" }, 405)
				: json({ error: "Not Found" }, 404);
		} catch (err) {
			if (err instanceof HttpError) {
				return json({ error: err.message }, err.status);
			}
			console.error(err);
			return json({ error: "Internal Server Error" }, 500);
		}
	};

	return { api, handler };
};
