import { createMizuEndpoint } from "./lib/endpoint";

export const subscribe = createMizuEndpoint(
	"/subscribe",
	{ method: "POST" },
	async (ctx) => {},
);

export const check = createMizuEndpoint(
	"/check",
	{ method: "POST" },
	async (ctx) => {},
);

export const report = createMizuEndpoint(
	"/report",
	{ method: "POST" },
	async (ctx) => {},
);

export const getCustomer = createMizuEndpoint(
	"/get-customer",
	{ method: "GET" },
	async (ctx) => {},
);

export const upsertCustomer = createMizuEndpoint(
	"/upsert-customer",
	{ method: "POST" },
	async (ctx) => {},
);

export const webhook = createMizuEndpoint(
	"/webhook/:id",
	{ method: "POST" },
	async (ctx) => {
		const paramsId = ctx.params.id;
	},
);
