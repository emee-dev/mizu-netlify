import { integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const mizu_customers = pgTable("mizu_customers", {
  internalId: text("internal_id").primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  name: text("name").notNull(),
  email: text("email").notNull(),
  externalId: text("external_id"),
});

export const mizu_plans = pgTable("mizu_plans", {
  internalId: text("internal_id").primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  id: text("id").notNull(),
  name: text("name").notNull(),
  amount: integer("amount"),
  interval: text("interval"),
  includes: text("includes").notNull().$defaultFn(() => JSON.stringify([])),
  version: integer("version").notNull().$defaultFn(() => 1),
  hash: text("hash").notNull().unique(),
});

export const mizu_entitlements = pgTable("mizu_entitlements", {
  internalId: text("internal_id").primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  planId: text("plan_id").notNull().unique(),
  planInternalId: text("plan_internal_id").notNull().unique(),
  customerId: text("customer_id").notNull(),
  features: text("features").notNull().$defaultFn(() => JSON.stringify([])),
});

export const mizu_subscriptions = pgTable("mizu_subscriptions", {
  internalId: text("internal_id").primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  planInternalId: text("plan_internal_id").notNull(),
  planId: text("plan_id").notNull(),
  customerId: text("customer_id").notNull(),
  reference: text("reference").notNull().unique(),
  status: text("status").notNull(),
  periodStart: text("period_start").notNull(),
  periodEnd: text("period_end").notNull(),
});

export const stripe_sessions = pgTable("stripe_sessions", {
  internalId: text("internal_id").primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  reference: text("reference").notNull(),
  customerId: text("customer_id"),
  status: text("status").notNull(),
  stripeProductInternalId: text("stripe_product_internal_id").notNull(),
  interval: text("interval").notNull(),
  periodStart: text("period_start"),
  periodEnd: text("period_end"),
  createdAt: timestamp("created_at").notNull(),
});

export const stripe_tasks = pgTable("stripe_tasks", {
  internalId: text("internal_id").primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  subscriptionId: text("subscription_id").notNull(),
  interval: text("interval").notNull(),
  status: text("status").notNull(),
  event: text("event").notNull(),
  anchorAt: timestamp("anchor_at").notNull(),
  cycle: integer("cycle").notNull(),
  nextRunAt: timestamp("next_run_at").notNull(),
  lockedAt: timestamp("locked_at"),
  attempts: integer("attempts").notNull(),
  lastBilledAt: timestamp("last_billed_at"),
  cancelledAt: timestamp("cancelled_at"),
});

export const stripe_products = pgTable("stripe_products", {
  internalId: text("internal_id").primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  id: text("id").notNull(),
  name: text("name"),
  interval: text("interval").notNull(),
  amount: integer("amount").notNull(),
  mizuInternalId: text("mizu_internal_id").notNull(),
});
