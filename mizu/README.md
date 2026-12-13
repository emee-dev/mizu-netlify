<br>

<h1 align="center">Mizu</h1>

<h3 align="center">Your plans in code. Your billing data in your database.</h3>

<p align="center">
  An open-source, agent-native billing framework for TypeScript apps.<br>
  Define plans and entitlements once, with types, and skip the glue code.
</p>

<p align="center">
  <a href="https://mizufy.netlify.app"><strong>Website</strong></a> ·
  <a href="#cli"><strong>CLI</strong></a> ·
  <a href="#project-status"><strong>Status</strong></a> ·
  <a href="https://x.com/___emee_"><strong>Twitter</strong></a>
</p>

<p align="center">
  <a href="https://app.netlify.com/projects/soft-tarsier-5144a3/deploys">
    <img src="https://api.netlify.com/api/v1/badges/71239b40-9278-4ee0-8d1e-e186a2d51e77/deploy-status" alt="Netlify Status">
  </a>
</p>

---

## The problem

Adding billing to an app usually means choosing between two compromises:

- **Raw provider SDKs**, where you write the webhooks, sync logic and permission checks yourself.
- **Hosted billing platforms**, which hold your billing data and sit between you and your customers.

With Mizu it runs **inside your app**, keeps billing state **in your Postgres database**, and treats your TypeScript code as the source of truth for what you sell.

## Define what you sell

This is the API Mizu is being built around.

```ts
const moderator = feature({ id: "moderator", name: "Moderator", type: "boolean" });
const messages = feature({ id: "messages", name: "Messages", type: "metered" });

const free = plan({
  id: "free",
  name: "Free",
  includes: [messages({ limit: 500 })],
});

const pro = plan({
  id: "pro",
  name: "Pro",
  price: { amount: 100, interval: "month" },
  includes: [moderator(), messages({ limit: "unlimited" })],
});

export const mizu = createMizu({
  database: createDrizzleAdapter(db, { schema }),
  plans: [free, pro],
});
```

The goal: plan and feature IDs flow into the types of `subscribe`, `check` and `report`, so a typo becomes a compile error instead of a billing bug.

## Why Mizu

- **You own the data.** Customers, plans, entitlements and subscriptions are ordinary tables you can query and join.
- **Plans live in git.** Pricing changes are reviewed like any other code.
- **Agent-friendly.** A small, typed, declarative config is easy for coding agents to read and edit correctly.

## CLI

The CLI has two commands, `generate` and `push`.

```bash
pnpm dlx @trythis/mizu --help
```

### Config discovery

Both commands look for a file named `mizu.{ts,mts,cts,js,mjs,cjs}` that exports your Mizu instance. They search the working directory, then `app`, `src`, `src/app`, `src/lib`, `lib`, `server`, `src/server`, `config` and `src/config`. Use `--config <path>` if yours lives elsewhere.

### `mizu generate`

This command writes the required Drizzle schema (PostgreSQL) for Mizu's four tables: `customers`, `plans`, `entitlements` and `subscriptions`, it also includes the schemas required by your installed plugins.

```bash
mizu generate -o ./drizzle/generatedSchema.ts
```

| Option | Description | Default |
| --- | --- | --- |
| `-o, --output <path>` | File or directory to write to. Relative paths resolve against `--cwd`. | `generatedSchema.ts` in the current directory |
| `--cwd <path>` | Directory to search for your config | Current directory |
| `--config <path>` | Fallback config file, used if no `mizu.*` file is found | Auto-discovered |
| `-y, --yes` | Accept defaults without prompting | Off |


### `mizu push`

Will sync the plans in your code to your billing provider. **Syncing is not implemented yet.** Today the command only loads your config and checks that a database adapter is present. Always preview before pushing to ensure you don't mistakenly change pricing for your customers.

```bash
mizu push --cwd ./my-app --preview
```

| Option | Description | Default |
| --- | --- | --- |
| `-p, --preview` | Preview without making changes | Off |
| `--cwd <path>` | Directory to search for your config | Current directory |
| `--config <path>` | Fallback config file, used if no `mizu.*` file is found | Auto-discovered |

## Project status

Mizu is early, and being built in the open.

| Piece | State |
| --- | --- |
| Config discovery and loading | Working |
| `generate` for Drizzle + PostgreSQL | Working |
| Drizzle adapter (CRUD and transactions) | Unstable |
| Typed plan and feature IDs | Working |
| Effective plugin system | Working |
| Typed trpc like client | Working |
| `subscribe`, `check`, `report`, customer APIs | Unstable |
| `push`, Stripe plugin, webhooks, client | Unstable |
| Netlify Database integration | Implemented |

## Contributing

Issues and pull requests are welcome. Mizu is free and open source under the [MIT License](./LICENSE).

## Sponsors

Want to help keep Mizu maintained? [Become a sponsor →](https://buymeacoffee.com/emee_dev)