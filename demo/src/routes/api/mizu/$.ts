import { mizu } from "#/lib/mizu";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/mizu/$")({
	server: {
		handlers: {
			ANY: ({ request }) => mizu.handler(request, "/api/mizu"),
		},
	},
});
