ALTER TABLE "mizu_customers" ADD PRIMARY KEY ("internal_id");--> statement-breakpoint
ALTER TABLE "mizu_entitlements" ADD PRIMARY KEY ("internal_id");--> statement-breakpoint
ALTER TABLE "mizu_plans" ADD PRIMARY KEY ("internal_id");--> statement-breakpoint
ALTER TABLE "mizu_subscriptions" ADD PRIMARY KEY ("internal_id");--> statement-breakpoint
ALTER TABLE "stripe_products" ADD PRIMARY KEY ("internal_id");--> statement-breakpoint
ALTER TABLE "stripe_sessions" ADD PRIMARY KEY ("internal_id");--> statement-breakpoint
ALTER TABLE "stripe_tasks" ADD PRIMARY KEY ("internal_id");