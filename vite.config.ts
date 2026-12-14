import { defineConfig, type PluginOption } from "vite";
import { devtools } from "@tanstack/devtools-vite";
import netlify from "@netlify/vite-plugin-tanstack-start";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";

import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";

const config = defineConfig((_) => {
	const isDev = (process.env.ON_MY_LOCAL_MACHINE ?? "")?.length >= 1;

	const plugins: PluginOption[] = [
		devtools(),
		...(isDev
			? [nitro({ rollupConfig: { external: [/^@sentry\//] } })]
			: []),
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
