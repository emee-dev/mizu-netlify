CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL UNIQUE,
	"expires_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"name" text,
	"email" text NOT NULL UNIQUE,
	"password_hash" text NOT NULL,
	"mizu_customer_id" text UNIQUE,
	"createdAt" timestamp with time zone,
	"updatedAt" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "mizu_customers" (
	"internal_id" text NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"external_id" text
);
--> statement-breakpoint
CREATE TABLE "mizu_entitlements" (
	"internal_id" text NOT NULL,
	"plan_id" text NOT NULL UNIQUE,
	"plan_internal_id" text NOT NULL UNIQUE,
	"customer_id" text NOT NULL,
	"features" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mizu_plans" (
	"internal_id" text NOT NULL,
	"id" text NOT NULL,
	"name" text NOT NULL,
	"amount" integer,
	"interval" text,
	"includes" text NOT NULL,
	"version" integer NOT NULL,
	"hash" text NOT NULL UNIQUE
);
--> statement-breakpoint
CREATE TABLE "mizu_subscriptions" (
	"internal_id" text NOT NULL,
	"plan_internal_id" text NOT NULL,
	"plan_id" text NOT NULL,
	"customer_id" text NOT NULL,
	"reference" text NOT NULL UNIQUE,
	"status" text NOT NULL,
	"period_start" text NOT NULL,
	"period_end" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stripe_products" (
	"internal_id" text NOT NULL,
	"id" text NOT NULL,
	"name" text,
	"interval" text NOT NULL,
	"amount" integer NOT NULL,
	"mizu_internal_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stripe_sessions" (
	"internal_id" text NOT NULL,
	"reference" text NOT NULL,
	"customer_id" text,
	"status" text NOT NULL,
	"stripe_product_internal_id" text NOT NULL,
	"interval" text NOT NULL,
	"period_start" text,
	"period_end" text,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stripe_tasks" (
	"internal_id" text NOT NULL,
	"subscription_id" text NOT NULL,
	"interval" text NOT NULL,
	"status" text NOT NULL,
	"event" text NOT NULL,
	"anchor_at" timestamp NOT NULL,
	"cycle" integer NOT NULL,
	"next_run_at" timestamp NOT NULL,
	"locked_at" timestamp,
	"attempts" integer NOT NULL,
	"last_billed_at" timestamp,
	"cancelled_at" timestamp
);
--> statement-breakpoint
CREATE INDEX "session_user_idx" ON "sessions" ("user_id");--> statement-breakpoint
CREATE INDEX "session_token_idx" ON "sessions" ("token_hash");--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;