import "dotenv/config";
import { createMizu } from "@trythis/mizu";
import { createDrizzleAdapter } from "@trythis/mizu/drizzle";
import { stripe } from "@trythis/mizu/stripe/server";
import db from "../db";
import * as schema from "../db/schema";
import { free, pro, ultra } from "./plans";
import { urls } from "./utils";

export const mizu = createMizu({
	database: createDrizzleAdapter(db, { schema }),
	plans: [free, pro, ultra],
	plugins: [stripe(urls)],
});
