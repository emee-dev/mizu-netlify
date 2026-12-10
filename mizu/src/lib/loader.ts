import { createJiti } from "jiti";
import { existsSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { Mizu } from "..";
import { Result } from "./utils";

export function isMizu(value: unknown): Mizu | null {
	let _value = value as Mizu;
	if (value === null || typeof value !== "object") return null;

	if (typeof _value._ !== "object") return null;

	if (typeof _value?.handler !== "function" && "database" in _value._)
		return null;
	return value as Mizu;
}

export async function loadMizuConfig({
	configPath,
	cwd = process.cwd(),
}: {
	configPath: string;
	cwd: string;
}): Promise<Result<Mizu>> {
	try {
		const jiti = createJiti(pathToFileURL(cwd + "/").href, {
			interopDefault: true,
		});

		const mod = await jiti.import<Record<string, any>>(
			resolve(configPath),
		);

		const mizu = Object.values(mod).find(
			(item) => isMizu(item) ?? isMizu(item?.default),
		);

		if (!mizu) {
			throw new Error("Failed to load mizu config");
		}

		return {
			ok: true,
			value: mizu,
		};
	} catch (error) {
		return {
			ok: false,
			error: error as Error,
		};
	}
}

export function mizuCandidates(cwd: string, config: string = ""): string[] {
	const MIZU_DIRS = [
		"",
		"app",
		"src",
		"src/app",
		"src/lib",
		"lib",
		"server",
		"src/server",
		"config",
		"src/config",
	];

	const MIZU_EXTENSIONS = ["ts", "mts", "cts", "js", "mjs", "cjs"];
	const candidates: string[] = [];
	for (const dir of MIZU_DIRS) {
		for (const ext of MIZU_EXTENSIONS) {
			candidates.push(join(cwd, dir, `mizu.${ext}`));
		}
	}

	if (config?.length) {
		candidates.push(config);
	}

	return candidates;
}

function isFile(path: string): boolean {
	try {
		return existsSync(path) && statSync(path).isFile();
	} catch {
		return false;
	}
}

export function findMizuConfig(cwd: string, config = ""): string | null {
	return mizuCandidates(cwd, config).find(isFile) ?? null;
}
