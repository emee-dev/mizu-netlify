import {
	and,
	asc,
	desc,
	eq,
	getTableColumns,
	gt,
	gte,
	ilike,
	inArray,
	isNotNull,
	isNull,
	like,
	lt,
	lte,
	ne,
	not,
	notIlike,
	notInArray,
	notLike,
	or,
	type SQL,
} from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type {
	Insert,
	Merge,
	MizuPluginDBSchema,
	Row,
	Update,
	Where,
} from "./types";

type PgDb = {
	select(): any;
	insert(table: PgTable): any;
	update(table: PgTable): any;
	delete(table: PgTable): any;
	transaction<T>(fn: (tx: any) => Promise<T>): Promise<T>;
};

type Options<M extends MizuPluginDBSchema> = {
	schema: { [K in keyof M]: PgTable }; 
	mizuSchema: M;
};

export class Adapter<M extends MizuPluginDBSchema> {
	constructor(
		private db: PgDb,
		private opts: Options<M>,
	) {
		for (const model of Object.keys(opts.mizuSchema)) {
			if (!opts.schema[model])
				throw new Error(
					`Drizzle schema is missing table "${model}"`,
				);
		}
	}

	async findOne<K extends keyof M & string>(args: {
		model: K;
		where: Where<M[K]>;
	}): Promise<Row<M[K]> | null> {
		const table = this.table(args.model);
		const rows = await this.db
			.select()
			.from(table)
			.where(this.where(table, args.where))
			.limit(1);
		return rows[0] ? this.read(args.model, rows[0]) : null;
	}

	async findMany<K extends keyof M & string>(args: {
		model: K;
		where?: Where<M[K]>;
		limit?: number;
		offset?: number;
		sortBy?: {
			field: keyof Row<M[K]> & string;
			direction?: "asc" | "desc";
		};
	}): Promise<Row<M[K]>[]> {
		const table = this.table(args.model);
		let q = this.db
			.select()
			.from(table)
			.where(this.where(table, args.where))
			.$dynamic();
		if (args.sortBy) {
			const col = this.column(table, args.sortBy.field);
			q = q.orderBy(
				args.sortBy.direction === "desc" ? desc(col) : asc(col),
			);
		}
		if (args.limit !== undefined) q = q.limit(args.limit);
		if (args.offset !== undefined) q = q.offset(args.offset);
		const rows: Record<string, unknown>[] = await q;
		return rows.map((r) => this.read(args.model, r));
	}

	async create<K extends keyof M & string>(args: {
		model: K;
		data: Insert<M[K]>;
	}): Promise<Row<M[K]>> {
		const table = this.table(args.model);
		const data = this.write(args.model, args.data);
		for (const [name, f] of Object.entries(this.fields(args.model))) {
			if (data[name] === undefined && f.defaultValue)
				data[name] = f.defaultValue(); // raw db value
		}
		const rows = await this.db.insert(table).values(data).returning();
		return this.read(args.model, rows[0]);
	}

	/** Updates every matching row, returns the first updated row (null if none matched). */
	async update<K extends keyof M & string>(args: {
		model: K;
		where: Where<M[K]>;
		update: Update<M[K]>;
	}): Promise<Row<M[K]> | null> {
		const table = this.table(args.model);
		const rows = await this.db
			.update(table)
			.set(this.write(args.model, args.update))
			.where(this.requireWhere(table, args.where))
			.returning();
		return rows[0] ? this.read(args.model, rows[0]) : null;
	}

	/** Deletes every matching row. */
	async delete<K extends keyof M & string>(args: {
		model: K;
		where: Where<M[K]>;
	}): Promise<void> {
		const table = this.table(args.model);
		await this.db
			.delete(table)
			.where(this.requireWhere(table, args.where));
	}

	/**
	 * Returns a NEW adapter (same db) whose mizuSchema is `{ ...this.mizuSchema, ...other }` (shallow, `other` wins).
	 * The drizzle `schema` must contain a table for every merged model, otherwise this throws.
	 * Types change with every merge, so bind the result to a new variable.
	 */
	merge<N extends MizuPluginDBSchema>(mizuSchema: N): Adapter<Merge<M, N>> {
		return new Adapter<Merge<M, N>>(this.db, {
			schema: this.opts.schema as any,
			mizuSchema: {
				...this.opts.mizuSchema,
				...mizuSchema,
			} as Merge<M, N>,
		});
	}

	/** BEGIN/COMMIT, ROLLBACK on throw. `tx` has the same API. Nested calls become SAVEPOINTs. */
	transaction<T>(fn: (tx: Adapter<M>) => Promise<T>): Promise<T> {
		return this.db.transaction((tx) =>
			fn(new Adapter<M>(tx, this.opts)),
		);
	}

	private table(model: keyof M & string): PgTable {
		return this.opts.schema[model];
	}

	private fields(model: keyof M & string) {
		const t = this.opts.mizuSchema[model];
		if (!t) throw new Error(`Model "${model}" not found in mizuSchema`);
		return t.fields;
	}

	/** app -> db: runs `serde.write` on every provided, non-null field. */
	private write(
		model: keyof M & string,
		data: object,
	): Record<string, any> {
		const out: Record<string, any> = { ...data };
		for (const [name, f] of Object.entries(this.fields(model))) {
			if (f.serde && out[name] != null)
				out[name] = f.serde.write(out[name]);
		}
		return out;
	}

	/** db -> app: runs `serde.read` on every non-null field. */
	private read<K extends keyof M & string>(
		model: K,
		row: Record<string, any>,
	): Row<M[K]> {
		const out = { ...row };
		for (const [name, f] of Object.entries(this.fields(model))) {
			if (f.serde && out[name] != null)
				out[name] = f.serde.read(out[name]);
		}
		return out as Row<M[K]>;
	}

	private column(table: PgTable, field: string) {
		const col = getTableColumns(table)[field];
		if (!col) throw new Error(`Field "${field}" not found`);
		return col;
	}

	/** update/delete refuse to run without at least one condition. */
	private requireWhere(table: PgTable, where: Record<string, any>): SQL {
		const sql = this.where(table, where);
		if (!sql)
			throw new Error(
				"update/delete requires at least one condition",
			);
		return sql;
	}

	/** Top-level keys are AND-ed. See `Where` for the shape. */
	private where(
		table: PgTable,
		where?: Record<string, any>,
	): SQL | undefined {
		if (!where) return undefined;
		const parts: (SQL | undefined)[] = [];

		for (const [key, value] of Object.entries(where)) {
			if (value === undefined) continue;
			if (key === "AND")
				parts.push(
					and(
						...value.map((w: any) =>
							this.where(table, w),
						),
					),
				);
			else if (key === "OR")
				parts.push(
					or(
						...value.map((w: any) =>
							this.where(table, w),
						),
					),
				);
			else if (key === "NOT") {
				const inner = this.where(table, value);
				if (inner) parts.push(not(inner));
			} else if (key === "RAW")
				parts.push(value(getTableColumns(table)));
			else parts.push(this.filter(this.column(table, key), value));
		}
		return and(...parts);
	}

	/** One column: a plain value (eq), null (IS NULL) or an operators object. */
	private filter(col: PgColumn, f: any): SQL | undefined {
		if (f === null) return isNull(col);
		if (typeof f !== "object" || f instanceof Date || Array.isArray(f))
			return eq(col, f);

		const parts: (SQL | undefined)[] = [];
		for (const [op, v] of Object.entries<any>(f)) {
			if (v === undefined) continue;
			switch (op) {
				case "eq":
					parts.push(v === null ? isNull(col) : eq(col, v));
					break;
				case "ne":
					parts.push(
						v === null ? isNotNull(col) : ne(col, v),
					);
					break;
				case "gt":
					parts.push(gt(col, v));
					break;
				case "gte":
					parts.push(gte(col, v));
					break;
				case "lt":
					parts.push(lt(col, v));
					break;
				case "lte":
					parts.push(lte(col, v));
					break;
				case "in":
					parts.push(inArray(col, v));
					break;
				case "notIn":
					parts.push(notInArray(col, v));
					break;
				case "like":
					parts.push(like(col, v));
					break;
				case "notLike":
					parts.push(notLike(col, v));
					break;
				case "ilike":
					parts.push(ilike(col, v));
					break;
				case "notIlike":
					parts.push(notIlike(col, v));
					break;
				case "isNull":
					parts.push(v ? isNull(col) : isNotNull(col));
					break;
				case "isNotNull":
					parts.push(v ? isNotNull(col) : isNull(col));
					break;
				case "AND":
					parts.push(
						and(
							...v.map((x: any) =>
								this.filter(col, x),
							),
						),
					);
					break;
				case "OR":
					parts.push(
						or(
							...v.map((x: any) =>
								this.filter(col, x),
							),
						),
					);
					break;
				case "NOT": {
					const inner = this.filter(col, v);
					if (inner) parts.push(not(inner));
					break;
				}
				default:
					throw new Error(`Unknown operator "${op}"`);
			}
		}
		return and(...parts);
	}

	get(): MizuPluginDBSchema {
		return this.opts.mizuSchema;
	}
}
