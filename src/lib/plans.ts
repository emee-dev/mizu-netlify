import { feature, plan } from "@trythis/mizu/lib";

const msgs = feature({ id: "messages", name: "Messages", type: "metered" });
const moderator = feature({
	id: "moderator",
	name: "Moderator",
	type: "boolean",
});

export const free = plan({
	id: "free",
	name: "Free",
	includes: [msgs({ limit: 10 })],
});

export const pro = plan({
	id: "pro",
	name: "Pro",
	includes: [moderator(), msgs({ limit: "unlimited" })],
	price: {
		amount: 100,
		interval: "month",
	},
});

export const ultra = plan({
	id: "ultra",
	name: "Ultra",
	includes: [moderator(), msgs({ limit: "unlimited" })],
	price: {
		amount: 400,
		interval: "month",
	},
});
