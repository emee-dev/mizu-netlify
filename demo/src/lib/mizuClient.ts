import { createMizuClient } from "@trythis/mizu/client";
import { stripeClient } from "@trythis/mizu/stripe/client";
import type { mizu } from "./mizu";

export const mizuClient = createMizuClient<typeof mizu>()({
	baseURL: "/api/mizu",
	plugins: [stripeClient()],
});