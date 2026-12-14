"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { queryKeys } from "#/lib/utils";
import type { PublicUser } from "#/lib/auth/types";
import {
	getAuthFn,
	loginFn,
	logOutFn,
	registerFn,
	type LoginParams,
	type SignUpParams,
} from "#/lib/auth/auth.functions";

type AuthStatus = "loading" | "authenticated" | "unauthenticated";

interface AuthContextValue {
	status: AuthStatus;
	isAuthenticated: boolean;
	user: PublicUser | null;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
	const query = useQuery({
		queryKey: queryKeys.useAuth(),
		queryFn: getAuthFn,
	});

	const status: AuthStatus = query.isPending
		? "loading"
		: query.data?.isAuthenticated === true
			? "authenticated"
			: "unauthenticated";

	return (
		<AuthContext.Provider
			value={{
				status,
				isAuthenticated: status === "authenticated",
				user: query.data?.user || null,
			}}
		>
			{children}
		</AuthContext.Provider>
	);
}

export function useAuth(): AuthContextValue {
	const context = useContext(AuthContext);

	if (!context) {
		throw new Error("Auth components must be used within AuthProvider");
	}

	return context;
}

interface AuthComponentProps {
	children: ReactNode;
}

export function AuthLoading({ children }: AuthComponentProps) {
	const { status } = useAuth();

	if (status !== "loading") return null;

	return <>{children}</>;
}

export function Unauthenticated({ children }: AuthComponentProps) {
	const { status } = useAuth();

	if (status !== "unauthenticated") return null;

	return <>{children}</>;
}

export function Authenticated({ children }: AuthComponentProps) {
	const { status } = useAuth();

	if (status !== "authenticated") return null;

	return <>{children}</>;
}

export const useLogin = () => {
	const qc = useQueryClient();
	const router = useRouter();

	return useMutation({
		mutationKey: queryKeys.useLogin(),
		mutationFn: (data: LoginParams) => loginFn({ data }),
		onSuccess(result) {
			if (!result?.success) return;

			qc.invalidateQueries({ queryKey: queryKeys.useAuth() });

			router.navigate({ to: "/" });
		},
	});
};

export const useRegister = () => {
	const qc = useQueryClient();
	const router = useRouter();

	return useMutation({
		mutationKey: queryKeys.useRegister(),
		mutationFn: (data: SignUpParams) => registerFn({ data }),
		onSuccess(result) {
			if (!result?.success) return;

			qc.invalidateQueries({ queryKey: queryKeys.useAuth() });

			router.navigate({ to: "/" });
		},
	});
};

export const useLogOut = () => {
	const qc = useQueryClient();
	const router = useRouter();

	return useMutation({
		mutationKey: queryKeys.useLogOut(),
		mutationFn: () => logOutFn({}),
		onSuccess(result) {
			if (!result?.success) return;

			qc.invalidateQueries({ queryKey: queryKeys.useAuth() });

			router.navigate({ to: "/" });
		},
	});
};
