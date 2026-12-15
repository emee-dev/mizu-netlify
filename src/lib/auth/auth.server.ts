import "@tanstack/react-start/server-only";
import { compare, hash } from "bcryptjs";
import { eq } from "drizzle-orm";
import db from "@/db";
import {
	users,
	mizu_customers,
	mizu_entitlements,
	mizu_subscriptions,
	sessions,
	stripe_sessions,
	stripe_tasks,
} from "@/db/schema";
import { mizu } from "../mizu";
import { createSession, deleteSession, getSession } from "./session.server";
import type {
	AuthenticationState,
	AuthOptions,
	AuthResponse,
	RegisterOptions,
} from "./types";

function normalizeEmail(email: string): string {
	return email.trim().toLowerCase();
}

export async function register(args: RegisterOptions): Promise<AuthResponse> {
	const email = normalizeEmail(args.email);

	if (!email || args.password.length < 8) {
		return { success: false, message: "Invalid registration details." };
	}

	try {
		// `return await` so that a rejected transaction reaches the catch below
		return await db.transaction(async (tx) => {
			const [existingUser] = await tx
				.select()
				.from(users)
				.where(eq(users.email, email))
				.limit(1);

			if (existingUser) {
				return {
					success: false,
					message: "An account with this email already exists.",
				};
			}

			const passwordHash = await hash(args.password, 12);

			const [user] = await tx
				.insert(users)
				.values({ email, name: args.name, passwordHash })
				.returning();

			if (!user) {
				return {
					success: false,
					message: "Database error unable to persist customer record.",
				};
			}

			const mizuCustomer = await mizu.upsertCustomer({
				name: args.name,
				email,
				externalId: user.id,
			});

			const mizuInternalId = mizuCustomer?.internalId;

			if (!mizuInternalId?.length) {
				throw tx.rollback();
			}

			await tx
				.update(users)
				.set({ mizuInternalId })
				.where(eq(users.id, user.id));

			await createSession(tx, user.id);

			return { success: true };
		});
	} catch (error) {
		console.log("Registration failed:", error);

		return {
			success: false,
			message: "Registration failed. Please try again.",
		};
	}
}

export async function login(args: AuthOptions): Promise<AuthResponse> {
	const email = normalizeEmail(args.email);

	const [user] = await db
		.select()
		.from(users)
		.where(eq(users.email, email))
		.limit(1);

	if (!user || !(await compare(args.password, user.passwordHash))) {
		return { success: false, message: "Invalid email or password." };
	}

	await createSession(db, user.id);

	return { success: true };
}

export async function logOut(): Promise<AuthResponse> {
	try {
		await deleteSession(db);
		return { success: true };
	} catch (error) {
		console.error("Logout failed:", error);
		return {
			success: false,
			message: "Logout failed. Please try again.",
		};
	}
}

export async function isAuthenticated(): Promise<AuthenticationState> {
	try {
		const session = await getSession(db);

		if (!session) return { isAuthenticated: false, user: null };

		return {
			isAuthenticated: true,
			user: {
				id: session.user.id,
				email: session.user.email,
				name: session.user.name,
				mizuInternalId: session.user.mizuInternalId,
			},
		};
	} catch (error) {
		console.error("Session lookup failed:", error);
		return { isAuthenticated: false, user: null };
	}
}

export async function resetDB() {
	try {
		await db.delete(mizu_customers);
		await db.delete(mizu_entitlements);
		await db.delete(mizu_subscriptions);
		await db.delete(sessions);
		await db.delete(stripe_sessions);
		await db.delete(stripe_tasks);
		await db.delete(users);
	} catch (error) {
		console.log(error);
	}
}
