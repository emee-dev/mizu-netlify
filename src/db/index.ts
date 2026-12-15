import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema.ts";
import { isLocal, DATABASE_URL } from "../lib/utils.ts";
import { drizzle as netlifyDrizzle } from "drizzle-orm/netlify-db";

function getDrizzle() {
	const url = DATABASE_URL ?? process.env.NETLIFY_DB_URL;

	if (!isLocal) {
		console.log("Using Netlify db prod");
		return netlifyDrizzle({ schema });
	}

	console.log("Using local postresql server.");
	if (!url?.length) {
		throw new Error(
			"Environment variable [DATABASE_URL] is not defined.",
		);
	}

	const client = new Pool({ connectionString: url });
	return drizzle({ client, schema });
}

const db = getDrizzle();

export type NormalConnection = typeof db;
export type TransactionConnection = Parameters<
	Parameters<NormalConnection["transaction"]>[0]
>[0];

export type Database = NormalConnection | TransactionConnection;

export default db;
