import { defineConfig, type PluginOption } from "vite";
import { devtools } from "@tanstack/devtools-vite";
import netlify from "@netlify/vite-plugin-tanstack-start";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";

import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";

const config = defineConfig(({ mode }) => {
	const isDev = mode === "development" || mode === "dev";

	const plugins: PluginOption[] = [
		devtools(),
		nitro({ rollupConfig: { external: [/^@sentry\//] } }),
		tailwindcss(),
		tanstackStart(),
		viteReact(),
	];

	if (!isDev) {
		plugins.push(netlify());
	}

	return {
		resolve: { tsconfigPaths: true },
		plugins,
		worker: {
			format: "es",
		},
	};
});

export default config;
