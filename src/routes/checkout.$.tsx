import { createFileRoute, useRouter } from "@tanstack/react-router";
import { mizuClient } from "#/lib/mizuClient";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
	Card as UICard,
} from "@/components/ui/card";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, CreditCard, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "#/hooks/use-auth";

export const Route = createFileRoute("/checkout/$")({
	component: RouteComponent,
});

export type CheckoutFormProps = {
	sessionId: string;
};

class ApiError extends Error {
	status: number;
	constructor(message: string, status: number) {
		super(message);
		this.status = status;
	}
}

function money(amount: number) {
	try {
		return new Intl.NumberFormat(undefined, {
			style: "currency",
			currency: "USD",
		}).format(amount ?? 0);
	} catch {
		return `USD ${amount}`;
	}
}

function cycleText(interval: string) {
	return `every ${interval}`;
}

type ResultProps = {
	success: boolean;
	message: string;
	shouldNavigate?: boolean;
};

function Result({ success, message, shouldNavigate }: ResultProps) {
	const router = useRouter();

	useEffect(() => {
		if (!shouldNavigate) return;

		router.navigate({ to: "/" });
	}, [shouldNavigate]);

	return (
		<Dialog open>
			<DialogContent showCloseButton={false}>
				<DialogHeader className="items-center text-center">
					{success ? (
						<CheckCircle2
							className="size-10 text-green-600"
							aria-hidden
						/>
					) : (
						<AlertCircle
							className="size-10 text-destructive"
							aria-hidden
						/>
					)}
					<DialogTitle>
						{success
							? "Payment successful"
							: "Payment failed"}
					</DialogTitle>
					<DialogDescription>{message}</DialogDescription>
				</DialogHeader>
			</DialogContent>
		</Dialog>
	);
}

function RouteComponent() {
	const router = useRouter();
	const params = Route.useParams();
	const sessionId = params._splat;
	const { user } = useAuth();

	const setup = useQuery({
		queryKey: ["checkout"],
		queryFn: () => mizuClient.stripe.getCheckout({ sessionId }),
		retry: false,
		staleTime: Infinity,
		refetchOnWindowFocus: false,
	});

	const product = setup.data?.plan;
	const [result, setResult] = useState<ResultProps | null>(null);

	const pay = useMutation({
		mutationFn: () =>
			mizuClient.stripe.createCheckout({
				sessionId,
				customerId: user?.mizuInternalId,
			}),
		onSuccess: () =>
			setResult({
				success: true,
				message: "The subscription is active and the webhooks were sent.",
				shouldNavigate: true,
			}),
		onError: (error) => {
			setResult({
				success: false,
				message: error.message,
				shouldNavigate: true,
			});
		},
	});

	const cancel = useMutation({
		mutationFn: () =>
			mizuClient.stripe.cancelCheckout({
				sessionId,
				customerId: user?.mizuInternalId,
			}),
		onSuccess: (data) => {
			if (!data?.ok) return;

			router.navigate({ to: "/" });
		},
	});

	const busy = pay.isPending || cancel.isPending;
	const done = pay.isSuccess || cancel.isSuccess;
	const editable = setup.isSuccess && !done;

	const feedback = (() => {
		if (setup.isError)
			return {
				kind: "error",
				title: "This checkout isn't available",
				text: setup.error.message,
			} as const;
		if (pay.isSuccess)
			return {
				kind: "success",
				title: "Payment successful",
				text: "The subscription is active and the webhooks were sent.",
			} as const;
		if (cancel.isSuccess)
			return {
				kind: "success",
				title: "Checkout cancelled",
				text: "The abandoned-checkout webhook was sent.",
			} as const;
		if (pay.error) {
			const status =
				pay.error instanceof ApiError ? pay.error.status : 0;
			return {
				kind: "error",
				title:
					status === 402
						? "Payment failed"
						: status === 403
							? "Wrong customer"
							: "Checkout error",
				text: pay.error.message,
			} as const;
		}
		if (cancel.error)
			return {
				kind: "error",
				title: "Couldn't cancel",
				text: cancel.error.message,
			} as const;
		return null;
	})();

	if (!sessionId) {
		throw new Error("Session id is required.");
	}

	if (result) return <Result {...result} />;

	return (
		<div className="pt-10">
			<UICard className="mx-auto w-full max-w-md">
				<CardHeader>
					<CardTitle className="flex items-center gap-2">
						<CreditCard
							className="size-5"
							aria-hidden
						/>
						Simulated checkout
					</CardTitle>
					<CardDescription>
						Choose a card to pay with.
					</CardDescription>
				</CardHeader>

				<CardContent className="space-y-5">
					{setup.isPending && (
						<div className="space-y-3" aria-busy="true">
							<Skeleton className="h-16 w-full" />
							<Skeleton className="h-9 w-full" />
							<Skeleton className="h-32 w-full" />
						</div>
					)}

					{product && (
						<div className="flex items-start justify-between gap-4 rounded-md border bg-muted/40 p-3">
							<div>
								<p className="font-medium">
									{product.name}
								</p>
								<p className="text-sm text-muted-foreground">
									Billed{" "}
									{cycleText(
										product?.interval,
									)}
								</p>
							</div>
							<p className="text-lg font-semibold tabular-nums">
								{money(product?.amount)}
							</p>
						</div>
					)}

					{feedback && (
						<Alert
							variant={
								feedback.kind === "error"
									? "destructive"
									: "default"
							}
						>
							{feedback.kind === "error" ? (
								<AlertCircle className="size-4" />
							) : (
								<CheckCircle2 className="size-4" />
							)}
							<AlertTitle>
								{feedback.title}
							</AlertTitle>
							<AlertDescription>
								{feedback.text}
							</AlertDescription>
						</Alert>
					)}
				</CardContent>

				{editable && (
					<CardFooter className="flex justify-between gap-3">
						<Button
							type="button"
							variant="outline"
							onClick={() => cancel.mutate()}
							disabled={busy}
						>
							{cancel.isPending && (
								<Loader2 className="animate-spin" />
							)}
							Cancel checkout
						</Button>
						<Button
							type="button"
							onClick={() => pay.mutate()}
							disabled={busy}
						>
							{pay.isPending && (
								<Loader2 className="animate-spin" />
							)}
							Pay{" "}
							{product
								? money(product?.amount)
								: ""}
						</Button>
					</CardFooter>
				)}
			</UICard>
		</div>
	);
}
