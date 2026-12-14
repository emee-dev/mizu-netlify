import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema.ts";
import { isLocal, DATABASE_URL } from "../lib/utils.ts";
// import { drizzle as netlifyDrizzle } from "drizzle-orm/netlify-db";
import { getConnectionString } from "@netlify/database";

function getDrizzle() {
	// if (!isLocal) {
	// 	console.log("Using Netlify db locally");
	// 	return netlifyDrizzle({ schema });
	// }

	const url =
		DATABASE_URL ?? process.env.NETLIFY_DB_URL ?? getConnectionString();

	console.log("Using local postresql server. DATABASE_URL", url);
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
