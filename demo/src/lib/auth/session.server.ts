import "@tanstack/react-start/server-only";
import {
	deleteCookie,
	getCookie,
	setCookie,
} from "@tanstack/react-start/server";
import { eq } from "drizzle-orm";
import { createHash, randomBytes } from "node:crypto";
import { type Database } from "@/db";
import { sessions, users } from "@/db/schema";
import { sessionDuration, sessionKey } from "../utils";

function hashToken(token: string): string {
	return createHash("sha256").update(token).digest("hex");
}

export async function getSession(db: Database) {
	const token = getCookie(sessionKey);

	if (!token) return null;

	const tokenHash = hashToken(token);

	const [record] = await db
		.select({ session: sessions, user: users })
		.from(sessions)
		.innerJoin(users, eq(sessions.userId, users.id))
		.where(eq(sessions.tokenHash, tokenHash))
		.limit(1);

	if (!record?.session.expiresAt) return null;

	if (record.session.expiresAt <= new Date()) {
		await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
		return null;
	}

	return record;
}

export async function createSession(
	db: Database,
	userId: string,
): Promise<void> {
	const token = randomBytes(32).toString("hex");
	const expiresAt = new Date(Date.now() + sessionDuration * 1000);

	await db.insert(sessions).values({
		userId,
		tokenHash: hashToken(token),
		expiresAt,
	});

	setCookie(sessionKey, token, {
		httpOnly: true,
		secure: process.env.NODE_ENV === "production",
		sameSite: "lax",
		path: "/",
		expires: expiresAt,
	});
}

export async function deleteSession(db: Database): Promise<void> {
	const token = getCookie(sessionKey);

	if (token) {
		await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
	}

	deleteCookie(sessionKey, { path: "/" });
}