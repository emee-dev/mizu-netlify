import { baseSchema } from "../schema";
import { Adapter } from "./adapter";

export function createDrizzleAdapter(
	db: unknown,
	opts: {
		schema: Record<string, unknown>;
	},
) {
	if (!opts.schema) {
		throw new Error("Drizzle Schema is required.");
	}

	return new Adapter(db as any, {
		schema: opts.schema as any,
		mizuSchema: baseSchema,
	});
}
