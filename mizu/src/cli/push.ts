import * as p from "@clack/prompts";
import { Command } from "commander";
import path from "node:path";
import { z } from "zod";
import { hashPlan } from "../lib/hash";
import { findMizuConfig, loadMizuConfig } from "../lib/loader";
import { Plan } from "../lib/plans";
import { Result } from "../lib/utils";
import { Database, Hashed, MizuPlan, toMizuPlans } from "../schema";

const PushOptionsSchema = z.object({
	preview: z.boolean().optional().default(false),
	cwd: z.string(),
	config: z.string().optional(),
});

type PushOptions = z.infer<typeof PushOptionsSchema>;

type CreateAction = {
	type: "created";
	productId: string;
	version: number;
	amount: number;
};
type UpdateAction = {
	type: "updated";
	productId: string;
	version: number;
	previousVersion: number;
	previousAmount: number;
	amount: number;
};
type SkippedAction = {
	type: "skipped";
	productId: string;
};

type Actions = CreateAction | UpdateAction | SkippedAction;

type Diff = {
	actions: Actions[];
	created: number;
	updated: number;
	skipped: number;
};

export const pushCommand = new Command("push")
	.description("Sync your local pricing configuration")
	.option("-p, --preview", "Preview without making changes", false)
	.option("--cwd <path>", "Working directory", process.cwd())
	.option("--config <path>", "Path to custom Mizu config")
	.action(async (rawOptions: PushOptions) => {
		const startedAt = performance.now();
		const parsed = PushOptionsSchema.safeParse(rawOptions);

		if (!parsed.success) {
			p.log.error(z.prettifyError(parsed.error));
			process.exitCode = 1;
			return;
		}

		const options = parsed.data;
		const cwd = path.resolve(options.cwd);

		p.intro(options.preview ? "Mizu · Preview" : "Mizu · Push");

		const s = p.spinner();

		try {
			s.start("Loading config…");

			const configPath = findMizuConfig(cwd, options.config);

			if (!configPath) {
				s.stop("Configuration not found");
				p.log.error(
					"No Mizu config found. Add a `mizu.ts` file or pass `--config <path>`.",
				);
				process.exit(1);
			}

			process.env.MIZU_STATE = "push";

			const loadConfig = await loadMizuConfig({
				cwd,
				configPath,
			});

			if (!loadConfig.ok) {
				throw new Error(
					`Failed to load config at ${configPath}`,
					{
						cause: loadConfig.error,
					},
				);
			}

			const config = loadConfig.value;
			const db = config._.database;

			if (!db) {
				s.stop("Database not configured");
				p.log.error(
					"Mizu database adapter is undefined or unsupported.",
				);
				process.exit(1);
			}

			s.clear();

			if (!options.preview) {
				const preflight = await isMigrated(db);
				if (!preflight.ok) {
					s.stop("Preflight check failed.");
					p.log.error(
						`Could not query the database. You may need to run migrations.\n${preflight.error.message}`,
					);
					process.exit(1);
				}
			}

			const { products, pluginsRegistry } = config._;

			const hashedPlans = hashCollection(products);
			const productIds = products.map((product) => product.id);

			s.start("Loading collection");
			const plans = await loadPlansSortedByVersion({
				db,
				productIds,
			});

			s.stop("Collections loaded\n");

			const isEmpty = plans.length === 0;

			let result: Diff;

			try {
				if (options.preview) {
					result = isEmpty
						? createPreview({
								hashedPlans:
									toMizuPlans(hashedPlans),
							})
						: diffPreview({
								hashedPlans:
									toMizuPlans(hashedPlans),
								dbPlans: plans,
							});
				} else {
					result = isEmpty
						? await create({
								db,
								hashedPlans:
									toMizuPlans(hashedPlans),
							})
						: await diff({
								db,
								hashedPlans:
									toMizuPlans(hashedPlans),
								dbPlans: plans,
							});
				}
			} catch (error: unknown) {
				p.log.error(
					`Push error: ${error instanceof Error ? error.message : String(error)}`,
				);
				console.error(error);
				p.outro("Push failed");
				process.exit(1);
			}

			const failedPlugins: string[] = [];

			if (!options.preview) {
				const syncPlans = await loadPlansSortedByVersion({
					db,
					productIds,
				});

				for (const [id, plugin] of Object.entries(
					pluginsRegistry,
				)) {
					try {
						await plugin.createPlans?.(syncPlans);
					} catch (error) {
						failedPlugins.push(id);
						p.log.error(
							`Plugin "${id}" failed to sync: ${error instanceof Error ? error.message : String(error)}`,
						);
					}
				}
			}

			for (const action of result.actions) {
				if (action.type === "created")
					console.log(
						`  ✦ Created ${action.productId} $${action.amount}`,
					);
				if (action.type === "updated")
					console.log(
						`  ↑ Updated ${action.productId} $${action.previousAmount} → $${action.amount}`,
					);
				if (action.type === "skipped")
					console.log(
						`  — Skipped ${action.productId} (no changes)`,
					);
			}

			const elapsed = Math.round(performance.now() - startedAt);

			p.log.info(
				`Changes · ${result.created} created · ${result.updated} updated · ${result.skipped} unchanged`,
			);

			if (failedPlugins.length === 0) {
				p.log.info(`Billing providers synced.`);
			}

			p.outro(`Done · ${elapsed}ms`);

			process.exit();
		} catch (err) {
			s.stop("Push failed");
			p.log.error(
				err instanceof Error ? err.message : "Unexpected error",
			);
			process.exit(1);
		}
	});

function hashCollection(args: Plan[]): Hashed<Plan>[] {
	return args.map((plan) => {
		const hash = hashPlan(plan);

		return {
			...plan,
			hash,
		};
	});
}

async function loadPlansSortedByVersion(args: {
	db: Database;
	productIds: string[];
}): Promise<MizuPlan[]> {
	const results = await Promise.all(
		args.productIds.map(async (id) => {
			const [plan] = await args.db.findMany({
				model: "mizu_plans",
				where: {
					id,
				},
				limit: 1,
				sortBy: {
					field: "version",
					direction: "desc",
				},
			});

			if (!plan) return null;

			return plan;
		}),
	);

	return results.filter(Boolean) as MizuPlan[];
}

function createPreview(args: {
	hashedPlans: Omit<MizuPlan, "internalId">[];
}): Diff {
	const result = {
		actions: [],
		created: 0,
		skipped: 0,
		updated: 0,
	} as Diff;

	args.hashedPlans.forEach(async (item) => {
		result.actions.push({
			type: "created",
			productId: item.id,
			version: item.version,
			amount: item.amount ?? 0,
		});
	});

	const totalCreated = result.actions.filter(
		(action) => action.type === "created",
	)?.length;

	result.created = totalCreated;

	return result;
}

function diffPreview(args: {
	hashedPlans: Omit<MizuPlan, "internalId">[];
	dbPlans: MizuPlan[];
}): Diff {
	const result = {
		actions: [],
		created: 0,
		skipped: 0,
		updated: 0,
	} as Diff;

	for (const hashedPlan of args.hashedPlans ?? []) {
		const dbPlan = args.dbPlans.find(
			(item) => item.id === hashedPlan.id,
		);

		// Plans has never been created initially.
		if (!dbPlan) {
			result.actions.push({
				type: "created",
				productId: hashedPlan.id,
				version: hashedPlan.version,
				amount: hashedPlan.amount ?? 0,
			});

			continue;
		}

		if (hashedPlan.hash !== dbPlan.hash) {
			// bump version and create a new record
			const previousVersion = dbPlan.version;
			const version = previousVersion + 1;

			const previousAmount = dbPlan.amount ?? 0;
			const amount = hashedPlan.amount ?? 0;

			const newPlan = {
				...hashedPlan,
				version,
			};

			result.actions.push({
				type: "updated",
				productId: newPlan.id,
				previousVersion,
				version,

				previousAmount,
				amount,
			});
		} else {
			// Skipped
			result.actions.push({
				type: "skipped",
				productId: dbPlan.id,
			});
		}
	}

	const totalCreated = result.actions.filter(
		(action) => action.type === "created",
	)?.length;
	const totalSkipped = result.actions.filter(
		(action) => action.type === "skipped",
	)?.length;
	const totalUpdated = result.actions.filter(
		(action) => action.type === "updated",
	)?.length;

	result.created = totalCreated;
	result.skipped = totalSkipped;
	result.updated = totalUpdated;

	return result;
}

async function create(args: {
	db: Database;
	hashedPlans: Omit<MizuPlan, "internalId">[];
}): Promise<Diff> {
	const result = {
		actions: [],
		created: 0,
		skipped: 0,
		updated: 0,
	} as Diff;

	await Promise.all(
		args.hashedPlans.map(async (item) => {
			await args.db.create({ model: "mizu_plans", data: item });

			result.actions.push({
				type: "created",
				productId: item.id,
				version: item.version,
				amount: item.amount ?? 0,
			});
		}),
	);

	const totalCreated = result.actions.filter(
		(action) => action.type === "created",
	)?.length;

	result.created = totalCreated;

	return result;
}

async function diff(args: {
	db: Database;
	hashedPlans: Omit<MizuPlan, "internalId">[];
	dbPlans: MizuPlan[];
}): Promise<Diff> {
	const result = {
		actions: [],
		created: 0,
		skipped: 0,
		updated: 0,
	} as Diff;

	for (const hashedPlan of args.hashedPlans ?? []) {
		const dbPlan = args.dbPlans.find(
			(item) => item.id === hashedPlan.id,
		);

		// Plans has never been created initially.
		if (!dbPlan) {
			await args.db.create({
				model: "mizu_plans",
				data: hashedPlan,
			});

			result.actions.push({
				type: "created",
				productId: hashedPlan.id,
				version: hashedPlan.version,
				amount: hashedPlan.amount ?? 0,
			});

			continue;
		}

		if (hashedPlan.hash !== dbPlan.hash) {
			// bump version and create a new record
			const previousVersion = dbPlan.version;
			const version = previousVersion + 1;

			const previousAmount = dbPlan.amount ?? 0;
			const amount = hashedPlan.amount ?? 0;

			const newPlan = {
				...hashedPlan,
				version,
			};

			await args.db.create({ model: "mizu_plans", data: newPlan });

			result.actions.push({
				type: "updated",
				productId: newPlan.id,
				previousVersion,
				version,

				previousAmount,
				amount,
			});
		} else {
			// Skipped
			result.actions.push({
				type: "skipped",
				productId: dbPlan.id,
			});
		}
	}

	const totalCreated = result.actions.filter(
		(action) => action.type === "created",
	)?.length;
	const totalSkipped = result.actions.filter(
		(action) => action.type === "skipped",
	)?.length;
	const totalUpdated = result.actions.filter(
		(action) => action.type === "updated",
	)?.length;

	result.created = totalCreated;
	result.skipped = totalSkipped;
	result.updated = totalUpdated;

	return result;
}

const REQUIRED_MODELS = [
	"mizu_customers",
	"mizu_entitlements",
	"mizu_plans",
	"mizu_subscriptions",
] as const;

function pickRandom<T>(items: readonly T[], count: number): T[] {
	const pool = [...items];
	return Array.from(
		{ length: Math.min(count, pool.length) },
		() => pool.splice(Math.floor(Math.random() * pool.length), 1)[0]!,
	);
}

async function isMigrated(db: Database): Promise<Result<undefined>> {
	try {
		await Promise.all(
			pickRandom(REQUIRED_MODELS, 2).map((model) =>
				db.findOne({ model, where: {} }),
			),
		);

		return { ok: true, value: undefined };
	} catch (error) {
		return {
			ok: false,
			error:
				error instanceof Error
					? error
					: new Error(String(error)),
		};
	}
}
