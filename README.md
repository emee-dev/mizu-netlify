<br>

<h1 align="center">Mizu</h1>

<h3 align="center">Build Stripe billing without the glue code</h3>

<p align="center">
  Define plans in code. Gate features. Track usage. Webhooks handled automatically.
</p>

<p align="center">
  <a href="https://mizufy.netlify.app"><strong>Website</strong></a> ·
  <a href="https://github.com/emee-dev/mizu-netlify/blob/main/mizu/README.md"><strong>Docs</strong></a> ·
  <a href="https://x.com/___emee_"><strong>Twitter</strong></a>

</p>

---

## What is Mizu?

Mizu is an embedded billing framework for TypeScript apps. It runs inside your app, uses your database, and gives you a typed API for products, subscriptions, entitlements, and usage billing without stitching together raw billing provider APIs and webhooks.

```ts
import { createMizu, feature, plan } from "@trythis/mizu";
import { createDrizzleAdapter } from "@trythis/mizu/drizzle";
import { createMizuClient } from "@trythis/mizu/client";
import db from "../db";
import * as schema from "../db/schema";
import { stripe } from "@trythis/mizu/stripe/server";
import { stripeClient } from "@trythis/mizu/stripe/client";

const moderator = feature({
    id: "moderator",
    name: "Moderator",
    type: "boolean",
});

const messages = feature({
    id: "messages",
    name: "Messages",
    type: "metered",
});

const free = plan({
    id: "free",
    name: "Free",
    includes: [messages({ limit: 500 })],
});

const pro = plan({
    id: "pro",
    name: "Pro",
    price: {
        amount: 100,
        interval: "month",
    },
    includes: [
        moderator(),
        messages({ limit: "unlimited" }),
    ],
});

export const mizu = createMizu({
  providers,
  database: createDrizzleAdapter(db, { schema }),
  plans: [free, pro],
  plugins: [stripe()]
});

export const mizuClient = createMizuClient<typeof mizu>()({
    baseURL: "/api/mizu",
    plugins: [stripeClient()]
});
```

### Why Mizu

Billing in general is either handled through low-level provider SDKs that require a lot of glue code, or through hosted platforms that own your billing data and sit between you and your customers. Mizu is an open-source agent native framework that runs inside your app, keeps billing state in your own database, and handles the Payment lifecycle so you don't have to.

## Contribution

Mizu is a free and open-source project licensed under the [MIT License](./LICENSE).

## Sponsors

Mizu is supported by companies and individuals who help keep the project maintained. Want to support Mizu? [Become a sponsor →](https://buymeacoffee.com/emee_dev)
