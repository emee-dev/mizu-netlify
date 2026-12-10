import * as p from "@clack/prompts";
import { Command } from "commander";
import path from "node:path";
import { z } from "zod";
import { findMizuConfig, loadMizuConfig } from "../lib/loader";

const PushOptionsSchema = z.object({
	preview: z.boolean().optional().default(false),
	cwd: z.string(),
	config: z.string().optional(),
});

type PushOptions = z.infer<typeof PushOptionsSchema>;

export const pushCommand = new Command("push")
	.description("update your pricing configuration")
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

			p.outro(
				`Done · ${Math.round(performance.now() - startedAt)}ms`,
			);

			process.exit();
		} catch (err) {
			s.stop("Push failed");
			p.log.error(
				err instanceof Error ? err.message : "Unexpected error",
			);
			process.exit(1);
		}
	});
