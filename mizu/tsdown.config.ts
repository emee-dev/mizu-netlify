import { defineConfig } from "tsdown";

export default defineConfig({
	entry: {
		index: "./src/index.ts",
		"drizzle/*": ["./src/drizzle/**/*.ts"],
		"cli/*": ["./src/cli/**/*.ts"],
		"plugins/*": ["./src/plugins/**/*.ts"],
		"lib/*": ["./src/lib/**/*.ts"],
	},
	platform: "neutral",
	dts: {
		eager: true,
	},
	unbundle: true,
	target: "node22",
	outDir: "dist",
});
