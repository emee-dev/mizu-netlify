import { MizuClientPlugin } from "../../client";
import { stripe } from "./server";

export const stripeClient = () => {
	return {
		id: "stripe" as const,
		version: "0.0.1",
		pathMethods: {
			"/stripe/poll": "GET",
			"/stripe/get-checkout": "POST",
			"/stripe/create-checkout": "POST",
			"/stripe/cancel-checkout": "POST",
		},
		$InferServerPlugin: {} as ReturnType<typeof stripe>,
	} satisfies MizuClientPlugin;
};
