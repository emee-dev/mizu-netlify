import type { SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

export type MizuFieldType = "string" | "number" | "boolean" | "date";

export interface MizuSerde {
	write: (data: any) => unknown;
	read: (data: any) => unknown;
}

export interface MizuField {
	type: MizuFieldType;
	required: boolean;
	unique?: boolean;
	defaultValue?: () => unknown;
	serde?: MizuSerde;
}

export interface MizuIndex {
	name: string;
	fields: string[];
	unique?: boolean;
}

export interface MizuTable {
	indexes?: MizuIndex[];
	fields: Record<string, MizuField>;
}

export type MizuPluginDBSchema = Record<string, MizuTable>;

/** Shallow merge: keys of `B` win over keys of `A`. */
export type Merge<A, B> = {
	[K in keyof A | keyof B]: K extends keyof B
		? B[K]
		: K extends keyof A
			? A[K]
			: never;
};

// ---------- inference ----------

type DbType = { string: string; number: number; boolean: boolean; date: Date };
type DbValue<F extends MizuField> = DbType[F["type"]];
type ReadValue<F extends MizuField> = F extends {
	serde: { read: (...args: any[]) => infer R };
}
	? R
	: DbValue<F>;

type WriteValue<F extends MizuField> = F extends {
	serde: { write: (data: infer W, ...args: any[]) => unknown };
}
	? W
	: DbValue<F>;

export type Row<T extends MizuTable> = {
	[K in keyof T["fields"]]: T["fields"][K]["required"] extends true
		? ReadValue<T["fields"][K]>
		: ReadValue<T["fields"][K]> | null;
};

type RawRow<T extends MizuTable> = {
	[K in keyof T["fields"]]: T["fields"][K]["required"] extends true
		? DbValue<T["fields"][K]>
		: DbValue<T["fields"][K]> | null;
};

export type Insert<T extends MizuTable> = {
	[K in keyof T["fields"] as T["fields"][K] extends { required: true }
		? T["fields"][K] extends { defaultValue: () => unknown }
			? never
			: K
		: never]: WriteValue<T["fields"][K]>;
} & {
	[K in keyof T["fields"] as T["fields"][K] extends { required: true }
		? T["fields"][K] extends { defaultValue: () => unknown }
			? K
			: never
		: K]?: WriteValue<T["fields"][K]> | null;
};

export type Update<T extends MizuTable> = {
	[K in keyof T["fields"]]?:
		| WriteValue<T["fields"][K]>
		| (T["fields"][K] extends { required: true } ? never : null);
};

// ---------- where (drizzle-style) ----------

type Ops<V> = {
	eq?: V | null;
	ne?: V | null;
	gt?: V;
	gte?: V;
	lt?: V;
	lte?: V;
	in?: V[];
	notIn?: V[];
	isNull?: boolean;
	isNotNull?: boolean;
	AND?: Ops<V>[];
	OR?: Ops<V>[];
	NOT?: Ops<V>;
} & ([V] extends [string]
	? { like?: string; notLike?: string; ilike?: string; notIlike?: string }
	: {});

/** `value` is shorthand for `{ eq: value }`; `null` (when the field is nullable) means IS NULL. */
type Filter<V> = V | Ops<NonNullable<V>>;

export type Where<T extends MizuTable> = {
	[K in keyof RawRow<T>]?: Filter<RawRow<T>[K]>;
} & {
	AND?: Where<T>[];
	OR?: Where<T>[];
	NOT?: Where<T>;
	RAW?: (table: { [K in keyof RawRow<T>]: PgColumn }) => SQL;
};
