import type { InferSelectModel } from "drizzle-orm";
import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

const createdAt = timestamp("createdAt", { withTimezone: true })
	.$defaultFn(() => new Date())
	.$onUpdateFn(() => new Date());

const updatedAt = timestamp("updatedAt", { withTimezone: true })
	.$defaultFn(() => new Date())
	.$onUpdateFn(() => new Date());

export const users = pgTable("users", {
	id: uuid("id").primaryKey().defaultRandom(),
	name: text("name"),
	email: text("email").unique().notNull(),
	passwordHash: text("password_hash").notNull(),
	mizuInternalId: text("mizu_customer_id").unique(),
	createdAt,
	updatedAt,
});

export const sessions = pgTable(
	"sessions",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		userId: uuid("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		tokenHash: text("token_hash").unique().notNull(),
		expiresAt: timestamp("expires_at", { withTimezone: true }),
	},
	(table) => [
		index("session_user_idx").on(table.userId),
		index("session_token_idx").on(table.tokenHash),
	],
);

export * from "./generatedSchema";


export type User = InferSelectModel<typeof users>