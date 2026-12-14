import {
	type Credentials,
	generateCredentials,
	loadCredentials,
	saveCredentials,
} from "#/lib/demo-creds";
import { AuthCard } from "@/components/auth-card";
import { Button } from "@/components/ui/button";
import {
	Field,
	FieldDescription,
	FieldError,
	FieldGroup,
	FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useLogin, useRegister } from "@/hooks/use-auth";
import { Link } from "@tanstack/react-router";
import { type SubmitEvent, useEffect, useState } from "react";

type View = "login" | "register";
const content = {
	login: {
		title: "Login to your account",
		description: "Enter your email and password to login",
		submit: "Login",
		pending: "Logging in...",
		prompt: "Don't have an account?",
		switchLabel: "Sign up",
		switchSearch: { view: "register" },
	},
	register: {
		title: "Create an account",
		description: "Enter your details below to get started",
		submit: "Sign up",
		pending: "Creating account...",
		prompt: "Already have an account?",
		switchLabel: "Login",
		switchSearch: {},
	},
} as const;

// export function AuthForm({ view }: { view: View }) {
// 	const login = useLogin();
// 	const register = useRegister();

// 	const isRegister = view === "register";
// 	const { error, isPending } = isRegister ? register : login;
// 	const text = content[view];

// 	const onSubmit = (ev: SubmitEvent<HTMLFormElement>) => {
// 		ev.preventDefault();

// 		const form = new FormData(ev.currentTarget);
// 		const name = form.get("name")?.toString() ?? "";
// 		const email = form.get("email")?.toString() ?? "";
// 		const password = form.get("password")?.toString() ?? "";

// 		if (isRegister) {
// 			register.mutate({ name, email, password });
// 		} else {
// 			login.mutate({ email, password });
// 		}
// 	};

// 	return (
// 		<AuthCard title={text.title} description={text.description}>
// 			<form onSubmit={onSubmit}>
// 				<FieldGroup>
// 					{isRegister && (
// 						<Field>
// 							<FieldLabel htmlFor="name">
// 								Name
// 							</FieldLabel>
// 							<Input
// 								id="name"
// 								name="name"
// 								type="text"
// 								placeholder="Jane Doe"
// 								autoComplete="name"
// 								required
// 							/>
// 						</Field>
// 					)}

// 					<Field>
// 						<FieldLabel htmlFor="email">
// 							Email
// 						</FieldLabel>
// 						<Input
// 							id="email"
// 							name="email"
// 							type="email"
// 							placeholder="m@example.com"
// 							autoComplete="email"
// 							required
// 						/>
// 					</Field>

// 					<Field>
// 						<FieldLabel htmlFor="password">
// 							Password
// 						</FieldLabel>
// 						<Input
// 							id="password"
// 							name="password"
// 							type="password"
// 							autoComplete={
// 								isRegister
// 									? "new-password"
// 									: "current-password"
// 							}
// 							minLength={isRegister ? 8 : undefined}
// 							required
// 						/>
// 					</Field>

// 					{error && (
// 						<FieldError>{error.message}</FieldError>
// 					)}

// 					<Field>
// 						<Button type="submit" disabled={isPending}>
// 							{isPending
// 								? text.pending
// 								: text.submit}
// 						</Button>

// 						<FieldDescription className="text-center">
// 							{text.prompt}{" "}
// 							<Link
// 								to="/"
// 								search={text.switchSearch}
// 							>
// 								{text.switchLabel}
// 							</Link>
// 						</FieldDescription>
// 					</Field>
// 				</FieldGroup>
// 			</form>
// 		</AuthCard>
// 	);
// }

// Keep your existing imports (AuthCard, Field, Input, Button, Link, hooks, content) and add:

export function AuthForm({ view }: { view: View }) {
	const login = useLogin();
	const register = useRegister();

	const isRegister = view === "register";
	const { error, isPending } = isRegister ? register : login;
	const text = content[view];

	const [prefill, setPrefill] = useState<Credentials | null>(null);

	// In an effect so it's SSR-safe: localStorage only exists in the browser
	useEffect(() => {
		setPrefill(isRegister ? generateCredentials() : loadCredentials());
	}, [isRegister]);

	const onSubmit = (ev: SubmitEvent<HTMLFormElement>) => {
		ev.preventDefault();

		const form = new FormData(ev.currentTarget);
		const name = form.get("name")?.toString() ?? "";
		const email = form.get("email")?.toString() ?? "";
		const password = form.get("password")?.toString() ?? "";

		const request = isRegister
			? register.mutateAsync({ name, email, password })
			: login.mutateAsync({ email, password });

		// Save only what actually worked. mutateAsync still resolves if this form
		// unmounts on redirect; failures are already shown through `error`.
		request.then(
			() => saveCredentials({ name, email, password }),
			() => {},
		);
	};

	return (
		<AuthCard title={text.title} description={text.description}>
			{/* The key remounts the form so new defaultValues apply */}
			<form key={`${view}-${prefill?.email}`} onSubmit={onSubmit}>
				<FieldGroup>
					{isRegister && (
						<Field>
							<FieldLabel htmlFor="name">
								Name
							</FieldLabel>
							<Input
								id="name"
								name="name"
								type="text"
								placeholder="Jane Doe"
								defaultValue={prefill?.name}
								autoComplete="name"
								required
							/>
						</Field>
					)}

					<Field>
						<FieldLabel htmlFor="email">
							Email
						</FieldLabel>
						<Input
							id="email"
							name="email"
							type="email"
							placeholder="m@example.com"
							defaultValue={prefill?.email}
							autoComplete="email"
							required
						/>
					</Field>

					<Field>
						<FieldLabel htmlFor="password">
							Password
						</FieldLabel>
						<Input
							id="password"
							name="password"
							type="password"
							defaultValue={prefill?.password}
							autoComplete={
								isRegister
									? "new-password"
									: "current-password"
							}
							minLength={isRegister ? 8 : undefined}
							required
						/>
					</Field>

					{error && (
						<FieldError>{error.message}</FieldError>
					)}

					<Field>
						<Button type="submit" disabled={isPending}>
							{isPending
								? text.pending
								: text.submit}
						</Button>

						<FieldDescription className="text-center">
							{text.prompt}{" "}
							<Link
								to="/"
								search={text.switchSearch}
							>
								{text.switchLabel}
							</Link>
						</FieldDescription>
					</Field>
				</FieldGroup>
			</form>
		</AuthCard>
	);
}
