import { defineConfig } from "tsdown";

export default defineConfig({
	entry: {
		index: "./src/index.ts",
		"cli/*": ["./src/cli/**/*.ts"],
		"client/*": ["./src/client/**/*.ts"],
		"drizzle/*": ["./src/drizzle/**/*.ts"],
		"lib/*": ["./src/lib/**/*.ts"],
		"plugins/*": ["./src/plugins/**/*.ts"],
	},
	platform: "neutral",
	dts: {
		eager: true,
	},
	unbundle: true,
	target: "node22",
	outDir: "dist",
	deps: {
		onlyBundle: false,
		neverBundle: (path) => {
			const mods = [] as string[];

			return (
				!!mods.find((module) => module === path) ||
				path.startsWith("node:")
			);
		},
	},
});
