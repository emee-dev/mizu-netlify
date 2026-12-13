import * as p from "@clack/prompts";
import { Command } from "commander";
import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { serializeSchema } from "../drizzle/serializer";
import { findMizuConfig, loadMizuConfig } from "../lib/loader";
import { Result } from "../lib/utils";
import { statSync } from "node:fs";
import { Mizu } from "..";
import { MizuPluginDBSchema } from "../drizzle/types";

const GenerateOptionsSchema = z.object({
	cwd: z.string(),
	config: z.string().optional(),
	output: z.string().optional(),
	yes: z.boolean().optional(),
});

const defaultOutput = "generatedSchema.ts";

type GenerateOptions = z.infer<typeof GenerateOptionsSchema>;

async function resolvePrompt(options: GenerateOptions, cwd: string) {
	const yes = options.yes === true;

	let output = options.output;

	if (!output && yes) {
		output = path.join(cwd, defaultOutput);
	} else if (!output && !yes) {
		const answer = unwrap<string>(
			await p.text({
				message: "Where should the schema be generated?",
				placeholder: defaultOutput,
				defaultValue: defaultOutput,
			}),
		);

		output = answer.trim() || defaultOutput;
	} else if (output) {
		output = path.resolve(cwd, output);
	}

	let _output = output as string;

	if (isDirSync(_output)) {
		_output = path.join(_output, defaultOutput);
	}

	return { output: _output };
}

export const generateCommand = new Command("generate")
	.description("Generate database schema")
	.option(
		"-o, --output <path>",
		"Output path for the generated schema",
		path.join(process.cwd(), defaultOutput),
	)
	.option("--cwd <path>", "Working directory", process.cwd())
	.option("--config <path>", "Path to custom Mizu config")
	.option("-y, --yes", "Accept defaults without prompting")
	.action(async (rawOptions: GenerateOptions) => {
		p.intro("Mizu · Generate");

		const startedAt = performance.now();

		const parsed = GenerateOptionsSchema.safeParse(rawOptions);
		if (!parsed.success) {
			throw new Error(z.prettifyError(parsed.error));
		}

		const cwd = path.resolve(parsed.data.cwd);
		const task = p.taskLog({ title: "Generating schema" });
		const fail = (msg: string): never => {
			task.error(msg);
			process.exit(1);
		};

		const { output } = await resolvePrompt(parsed.data, rawOptions.cwd);

		task.message("Reading Mizu config");

		const configPath = findMizuConfig(cwd, parsed.data.config);
		if (!configPath) {
			fail(
				"No Mizu config found. Add a `mizu.ts` file or pass `--config <path>`.",
			);
		}

		process.env.MIZU_STATE = "generate";

		const loaded = await loadMizuConfig({
			cwd,
			configPath: configPath!,
		});

		if (!loaded.ok) {
			return fail(
				`Failed to load config at ${configPath}: ${loaded.error}`,
			);
		}

		const config = loaded.value;

		task.message("Loading schema");

		const mizuTables = mergeSchemas(config);
		if (!mizuTables.ok) {
			return fail(
				`Failed to load tables: ${mizuTables.error.message}`,
			);
		}

		const tables = mizuTables.value;

		task.message(`Serializing schema`);

		let schema = null;
		let relation = null;

		schema = serializeSchema(tables);

		const src = [schema, relation].filter(Boolean).join("\n");

		const absoluteOutput = path.resolve(cwd, output);
		task.message("Writing schema file");

		await tryMakeDir(absoluteOutput);
		const writeResult = await tryWriteFile({
			path: absoluteOutput,
			src,
		});

		if (!writeResult.ok) {
			return fail("Failed to write schema file");
		}

		task.success("Schema generated");

		const duration = Math.round(performance.now() - startedAt);
		const relativeOutput =
			path.relative(cwd, absoluteOutput) || absoluteOutput;

		const tableNames = Object.keys(tables);
		const fileSize = Buffer.byteLength(src, "utf8");
		const lineCount = src.split("\n").length;

		const formatBytes = (bytes: number) =>
			bytes < 1024
				? `${bytes} B`
				: `${(bytes / 1024).toFixed(1)} KB`;

		const summary = [
			`Output   ${relativeOutput}`,
			`Config   ${path.relative(cwd, configPath!) || configPath}`,
			`Tables   ${tableNames.length}${
				tableNames.length > 0
					? ` (${tableNames.join(", ")})`
					: ""
			}`,
			`Size     ${formatBytes(fileSize)} · ${lineCount} lines`,
		].join("\n");

		p.note(summary, "Summary");

		p.outro(`Done · ${duration}ms`);

		process.exit();
	});

function mergeSchemas(mizu: Mizu): Result<MizuPluginDBSchema> {
	try {
		let baseSchema = mizu._.database;

		if (!baseSchema) {
			throw new Error("Failed to load Mizu adapter");
		}

		for (const plugin of mizu._.plugins ?? []) {
			baseSchema = baseSchema?.merge(plugin?.schema ?? {});
		}

		return {
			ok: true,
			value: baseSchema.get(),
		};
	} catch (error) {
		return {
			ok: false,
			error: error as Error,
		};
	}
}

function unwrap<T>(value: T | symbol): T {
	if (p.isCancel(value)) {
		p.cancel("Operation cancelled.");
		process.exit(1);
	}
	return value as T;
}

export async function tryMakeDir(dir: string) {
	try {
		await fs.mkdir(path.dirname(dir), {
			recursive: true,
		});
	} catch (_) {}
}

async function tryWriteFile({
	path,
	src,
}: {
	path: string;
	src: string;
}): Promise<Result<undefined>> {
	try {
		await fs.writeFile(path, src, "utf8");
		return {
			ok: true,
			value: undefined,
		};
	} catch (error) {
		return {
			ok: false,
			error: error as Error,
		};
	}
}

export function isDirSync(dirPath: string) {
	try {
		return statSync(dirPath).isDirectory();
	} catch (_) {
		return false;
	}
}
