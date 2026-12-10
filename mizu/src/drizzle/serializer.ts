import type { MizuPluginDBSchema } from "./types";
import { snakeCase } from "change-case";

const builders = {
	string: "text",
	number: "integer",
	boolean: "boolean",
	date: "timestamp",
} as const;

export function serializeSchema(schema: MizuPluginDBSchema): string {
	const imports = new Set(["pgTable", "text"]); // text is used by `id`
	const tables: string[] = [];

	for (const [model, table] of Object.entries(schema)) {
		const cols = [
			`  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),`,
		];

		for (const [name, f] of Object.entries(table.fields)) {
			const builder = builders[f.type];
			imports.add(builder);
			let col = `${builder}("${snakeCase(name)}")`;
			if (f.required) col += ".notNull()";
			if (f.unique) col += ".unique()";
			// NOTE: serialized with toString(), so defaultValue must be a self-contained function
			if (f.defaultValue)
				col += `.$defaultFn(${f.defaultValue.toString()})`;
			cols.push(`  ${name}: ${col},`);
		}

		const idx = (table.indexes ?? []).map((i) => {
			const fn = i.unique ? "uniqueIndex" : "index";
			imports.add(fn);
			return `  ${fn}("${i.name}").on(${i.fields.map((f) => `t.${f}`).join(", ")}),`;
		});

		tables.push(
			`export const ${model} = pgTable("${snakeCase(model)}", {\n${cols.join("\n")}\n}` +
				(idx.length ? `, (t) => [\n${idx.join("\n")}\n]` : "") +
				`);`,
		);
	}

	return `import { ${[...imports].sort().join(", ")} } from "drizzle-orm/pg-core";\n\n${tables.join("\n\n")}\n`;
}
