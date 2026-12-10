import { createHash } from "node:crypto";
import { AnyEntitlement, Plan } from "./utils";


function canonicalEntitlement(e: AnyEntitlement): string {
	return JSON.stringify([e.id, e.type, e.limit]);
}

export function canonicalizePlan(p: Plan): string {
	const includes = p.includes.map(canonicalEntitlement).sort();
	const price = p.price ? [p.price.amount, p.price.interval] : null;
	return JSON.stringify(["v1", p.id, price, includes]);
}

export function hashPlan(p: Plan): string {
	return createHash("sha256").update(canonicalizePlan(p)).digest("hex");
}
