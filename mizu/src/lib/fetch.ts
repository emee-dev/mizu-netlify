import { HttpMethod } from "./endpoint";

export type FetchOptions = {
	method?: HttpMethod;
	body?: unknown;
	query?: Record<string, unknown>;
	params?: Record<string, string>;
	headers?: HeadersInit;
	signal?: AbortSignal;
	credentials?: RequestCredentials;
};

export type ClientOptions<P> = {
	/**
	 * Absolute (https://app.com/api/mizu) or relative (/api/mizu).
	 */
	baseURL: string;
	plugins: P;
	headers?: HeadersInit;
	credentials?: RequestCredentials;
};

export type MizuFetch = <T = unknown>(
	path: string,
	options?: FetchOptions,
) => Promise<T>;

export class FetchError extends Error {
	readonly status: number;
	readonly data: unknown;

	constructor(message: string, status: number, data: unknown) {
		super(message);
		this.name = "FetchError";
		this.status = status;
		this.data = data;
	}
}

function resolveBaseURL(baseURL: string): string {
	const base = baseURL.replace(/\/+$/, "");

	// Already absolute: use as is
	if (/^https?:\/\//i.test(base)) return base;

	const origin = globalThis.location?.origin;
	if (!origin || origin === "null") {
		throw new Error(
			`Cannot resolve relative baseURL "${baseURL}" outside the browser. Pass an absolute URL.`,
		);
	}

	// Handles "/api/mizu", "api/mizu", "" and "//host.com/api"
	return new URL(base || "/", origin).href.replace(/\/+$/, "");
}

export function createFetch(options: ClientOptions<unknown>): MizuFetch {
	return async <T>(path: string, init: FetchOptions = {}): Promise<T> => {
		const method =
			init.method ?? (init.body === undefined ? "GET" : "POST");

		const resolved = path.replace(/:(\w+)/g, (_, key: string) => {
			const value = init.params?.[key];
			if (value === undefined)
				throw new Error(`Missing param: ${key}`);
			return encodeURIComponent(value);
		});

		// Resolved per request so that importing the client during SSR is safe
		const base = resolveBaseURL(options.baseURL);
		const suffix = resolved.replace(/^\/+/, "");
		const url = new URL(suffix ? `${base}/${suffix}` : base);

		for (const [key, value] of Object.entries(init.query ?? {})) {
			if (value != null) url.searchParams.set(key, String(value));
		}

		const headers = new Headers(options.headers);
		new Headers(init.headers).forEach((v, k) => headers.set(k, v));

		const hasBody = method !== "GET" && init.body !== undefined;
		if (hasBody && !headers.has("content-type")) {
			headers.set("content-type", "application/json");
		}

		const response = await fetch(url, {
			method,
			headers,
			// The body is always JSON encoded
			body: hasBody ? JSON.stringify(init.body) : undefined,
			signal: init.signal,
			credentials: init.credentials ?? options.credentials,
		});

		const text = await response.text();
		let data: any = null;
		try {
			data = text ? JSON.parse(text) : null;
		} catch {
			data = text;
		}

		if (!response.ok) {
			const message =
				typeof data?.error === "string"
					? data.error
					: response.statusText ||
						`Request failed (${response.status})`;

			throw new FetchError(message, response.status, data);
		}

		return data as T;
	};
}
