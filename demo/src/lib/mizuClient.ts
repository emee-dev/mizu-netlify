import { createMizuClient } from "@trythis/mizu/client";
import { stripeClient } from "@trythis/mizu/stripe/client";
import type { mizu } from "./mizu";

export const mizuClient = createMizuClient<typeof mizu>()({
	baseURL: "/api/mizu",
	plugins: [stripeClient()],
});

export type FeaturesIDs = typeof mizu.$infer.featureIDs;
export type PlanIDs = typeof mizu.$infer.planIDs;

export type BooleanFeatures = typeof mizu.$infer.boolean;
export type MeteredFeatures = typeof mizu.$infer.metered;
