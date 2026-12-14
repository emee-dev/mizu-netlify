import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema.ts";
import { isLocal, DATABASE_URL } from "../lib/utils.ts";
import { drizzle as netlifyDrizzle } from "drizzle-orm/netlify-db";

function getDrizzle() {
	// if (!isLocal) {
	// 	console.log("Using Netlify db locally");
	// 	return netlifyDrizzle({ schema });
	// }

	if (!DATABASE_URL?.length) {
		throw new Error(
			"Environment variable [DATABASE_URL] is not defined.",
		);
	}

	console.log("Using local postresql server.");
	const client = new Pool({ connectionString: DATABASE_URL });
	return drizzle({ client, schema });
}

const db = getDrizzle();

export type NormalConnection = typeof db;
export type TransactionConnection = Parameters<
	Parameters<NormalConnection["transaction"]>[0]
>[0];

export type Database = NormalConnection | TransactionConnection;

export default db;
