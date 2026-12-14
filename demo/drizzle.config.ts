import "dotenv/config";
import { defineConfig, type Config } from "drizzle-kit";
import { DATABASE_URL, isLocal } from "./src/lib/utils";

export function getDrizzleConfig(): Config {
	const config: Config = {
		dialect: "postgresql",
		schema: "./src/db/schema.ts",
		out: "netlify/database/migrations",
	};

	if (!isLocal) {
		return config;
	}

	if (!DATABASE_URL) {
		throw new Error(
			"Environment variable [DATABASE_URL] is not defined.",
		);
	}

	return {
		...config,
		out: "./drizzle",
		dbCredentials: {
			url: DATABASE_URL,
		},
	};
}

export default defineConfig(getDrizzleConfig()!);
