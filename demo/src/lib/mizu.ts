import { createMizu } from "@trythis/mizu";
import { createDrizzleAdapter } from "@trythis/mizu/drizzle";
import { feature, plan } from "@trythis/mizu/lib";
import { stripe } from "@trythis/mizu/stripe/server";
import db from "../db";
import * as schema from "../db/schema";

const msgs = feature({ id: "msgs", name: "Messages", type: "metered" });
const moderator = feature({
	id: "moderator",
	name: "Moderator",
	type: "boolean",
});

const free = plan({
	id: "free",
	name: "Free",
	includes: [msgs({ limit: 100 })],
});

const pro = plan({
	id: "pro",
	name: "Pro",
	includes: [moderator(), msgs({ limit: 100 })],
	price: {
		amount: 100,
		interval: "month",
	},
});

const ultra = plan({
	id: "ultra",
	name: "Ultra",
	includes: [moderator(), msgs({ limit: "unlimited" })],
	price: {
		amount: 400,
		interval: "month",
	},
});

export const mizu = createMizu({
	database: createDrizzleAdapter(db, { schema }),
	plans: [free, pro, ultra],
	plugins: [stripe()],
});
