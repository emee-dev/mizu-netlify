import { baseSchema } from "../schema";
import { MizuPluginDBSchema, MizuTable } from "./types";

type Simplify<T> = { [K in keyof T]: T[K] } & {};

type MergeFields<A, B> = Simplify<Omit<A, keyof B> & B>;

type MergeTable<A extends MizuTable, B extends MizuTable> = Simplify<
	Omit<A, keyof B | "fields"> &
		Omit<B, "fields"> & {
			fields: MergeFields<A["fields"], B["fields"]>;
		}
>;

type MergeSchema<A extends MizuPluginDBSchema, B extends MizuPluginDBSchema> = {
	[K in keyof A | keyof B]: K extends keyof A
		? K extends keyof B
			? MergeTable<A[K], B[K]>
			: A[K]
		: K extends keyof B
			? B[K]
			: never;
};

export type BaseSchema = typeof baseSchema;

export function mergeSchema<const T extends MizuPluginDBSchema>(
	pluginSchema: T,
): MergeSchema<BaseSchema, T> {
	const result: Record<string, MizuTable> = {};

	for (const schema of [baseSchema, pluginSchema] as MizuPluginDBSchema[]) {
		for (const [tableName, table] of Object.entries(schema)) {
			const existing = result[tableName];
			result[tableName] = existing
				? {
						...existing,
						...table,
						// Plugin fields win on conflict
						fields: {
							...existing.fields,
							...table.fields,
						},
					}
				: { ...table, fields: { ...table.fields } };
		}
	}

	return result as MergeSchema<BaseSchema, T>;
}
