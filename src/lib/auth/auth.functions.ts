import { createServerFn } from "@tanstack/react-start";
import z from "zod";
import {
	isAuthenticated,
	login,
	logOut,
	register,
	resetDB,
} from "./auth.server";

const SignUpSchema = z.object({
	name: z.string(),
	email: z.string(),
	password: z.string(),
});

const LoginSchema = SignUpSchema.omit({ name: true });

export type SignUpParams = z.infer<typeof SignUpSchema>;
export type LoginParams = z.infer<typeof LoginSchema>;

export const registerFn = createServerFn({ method: "POST" })
	.validator(SignUpSchema)
	.handler(({ data }) => register(data));

export const loginFn = createServerFn({ method: "POST" })
	.validator(LoginSchema)
	.handler(({ data }) => login(data));

export const logOutFn = createServerFn({ method: "POST" }).handler(() =>
	logOut(),
);

export const getAuthFn = createServerFn({ method: "GET" }).handler(() =>
	isAuthenticated(),
);

export const resetDBFn = createServerFn({ method: "GET" }).handler(() =>
	resetDB(),
);
