import { AuthForm } from "#/components/auth";
import { AuthLayout } from "#/components/auth-layout";
import { AuthLoadingState } from "#/components/auth-loader";
import { RefreshProvider } from "#/components/polling";
import { AvatarDropdown } from "#/components/user-avatar";
import { Authenticated, AuthLoading, Unauthenticated } from "#/hooks/use-auth";
import { useCustomer, useSubscribe, useUpGrade } from "#/hooks/use-billing";
import { useFunfactFeature, useSendMessage } from "#/hooks/use-funfact";
import { plans } from "#/lib/utils";
import { createFileRoute } from "@tanstack/react-router";
import {
	ArrowUp,
	Check,
	CircleHelp,
	CreditCard,
	Sparkles,
	Zap,
} from "lucide-react";
import {
	useCallback,
	useEffect,
	useState,
	type SubmitEventHandler,
} from "react";

export const Route = createFileRoute("/")({
	component: Layout,
	ssr: false,
	validateSearch: (
		search: Record<string, unknown>,
	): { view?: "register" } =>
		search.view === "register" ? { view: "register" } : {},
});

const facts = [
	"Netlify started as a way to make deploying static sites feel effortless—and helped popularize the Jamstack movement.",
	"The name “Netlify” combines “network” and “simplify,” reflecting the goal of making the web easier to build and ship.",
	"Netlify’s deploy previews give every pull request its own shareable URL before it reaches production.",
	"A site can have an unlimited number of deploy previews, each tied to a specific branch or pull request.",
	"Netlify Edge Functions run close to your visitors on a globally distributed edge network.",
	"Netlify Forms can collect submissions from a static HTML form without you running a form server.",
	"Netlify supports atomic deploys: a new version goes live all at once, so visitors don’t see a half-published site.",
	"You can roll back a Netlify site by publishing a previous deploy—no rebuild required.",
	"Netlify automatically provisions HTTPS certificates for custom domains through Let’s Encrypt.",
	"Netlify’s command-line tool is called Netlify CLI, and it can run a local version of your production environment.",
	"Build plugins let teams extend the build process with reusable steps from the Netlify ecosystem.",
	"Netlify Identity was an open-source authentication service designed for static sites.",
	"Split testing on Netlify can send different visitor segments to different deploys without changing your app code.",
	"Netlify supports Git-based workflows with GitHub, GitLab, and Bitbucket.",
	"Environment variables can be scoped to specific deploy contexts, like production, branch deploys, or previews.",
	"Netlify’s visual editor lets content teams work with content while seeing the page they are editing.",
	"Large Media used Git LFS to help developers manage large assets right alongside their source code.",
	"You can connect a custom domain to a Netlify site, or use the default netlify.app domain.",
	"Netlify’s build image includes common runtimes and tools, so many projects build without extra setup.",
	"Deploy notifications can keep your team in the loop when a site build succeeds or needs attention.",
];

type Message = { role: "user" | "assistant" | "alert"; text: string };

function Layout() {
	const { view = "login" } = Route.useSearch();

	return (
		<main className="min-h-screen bg-[#f4f6f5] px-3 py-4 text-[#202622] sm:px-6 sm:py-7">
			<section className="mx-auto flex h-[calc(100dvh-2rem)] max-h-[900px] max-w-[1200px] flex-col overflow-hidden rounded-[18px] border border-[#dfe5e1] bg-white shadow-[0_12px_50px_rgba(25,48,35,0.07)] sm:h-[calc(100dvh-3.5rem)]">
				<div className="flex h-12 shrink-0 items-center gap-3 border-b border-[#e8ece9] bg-[#fbfcfb] px-4 sm:px-6">
					<div className="flex gap-1.5" aria-hidden="true">
						<span className="h-2.5 w-2.5 rounded-full bg-[#f2a99d]" />
						<span className="h-2.5 w-2.5 rounded-full bg-[#f2d77f]" />
						<span className="h-2.5 w-2.5 rounded-full bg-[#9bd8b5]" />
					</div>
					<div className="flex h-7 flex-1 items-center justify-center rounded-md bg-[#f1f4f2] font-mono text-xs text-[#7d8981]">
						https://yourapp.com
					</div>

					<div className="w-fit gap-x-2.5 flex items-center">
						<Authenticated>
							<RefreshProvider />
							<AvatarDropdown />
						</Authenticated>
					</div>
				</div>
				<header className="flex h-14x shrink-0 items-center justify-between border-b border-[#e8ece9] px-5 sm:px-7"></header>
				<div className="flex min-h-0 flex-1 flex-col sm:flex-row">
					<Authenticated>
						<FunfactsAboutNetlify />
					</Authenticated>

					<AuthLoading>
						<AuthLoadingState />
					</AuthLoading>
					<Unauthenticated>
						<AuthLayout>
							<AuthForm view={view} />
						</AuthLayout>
					</Unauthenticated>
				</div>
			</section>
		</main>
	);
}

function FunfactsAboutNetlify() {
	const { data } = useCustomer();
	const [input, setInput] = useState("");
	const [messages, setMessages] = useState<Message[]>([]);
	const [deck, setDeck] = useState<number[]>([]);

	const { upgrade } = useUpGrade();
	const { funfact } = useFunfactFeature(data?.customer?.internalId);

	const sendText = useCallback(async () => {
		const text = input;

		let nextDeck = deck;
		if (nextDeck.length === 0) {
			nextDeck = Array.from(
				{ length: facts.length },
				(_, index) => index,
			);
			for (let index = nextDeck.length - 1; index > 0; index--) {
				const randomIndex = Math.floor(
					Math.random() * (index + 1),
				);
				[nextDeck[index], nextDeck[randomIndex]] = [
					nextDeck[randomIndex],
					nextDeck[index],
				];
			}
		}
		const [factIndex, ...remaining] = nextDeck;
		setDeck(remaining);
		setMessages((current) => [
			...current,
			{ role: "user", text },
			{ role: "assistant", text: facts[factIndex] },
		]);
	}, [input]);

	const { mutate } = useSendMessage(sendText, data.customer?.internalId);

	const activePlan = data.plan;
	const customer = data.customer;

	const limit = funfact?.limit ?? 0;
	const remaining = Math.max(0, funfact?.balance ?? 0);
	const exhausted = funfact?.allowed !== true;

	useEffect(() => {
		if (activePlan && exhausted) {
			setMessages((current) => [
				...current,
				{
					role: "alert",
					text: `You’ve used all ${limit} ${activePlan?.name} messages. Upgrade to Pro to keep exploring Netlify facts.`,
				},
			]);
			setInput("");
			return;
		}
	}, [limit, exhausted]);

	const sendMessage: SubmitEventHandler<HTMLFormElement> = (event) => {
		event.preventDefault();
		const text = input.trim();
		if (!text) return;

		mutate(undefined, {
			onSettled() {
				setInput("");
			},
		});
	};

	return (
		<>
			<aside className="flex max-h-[38%] w-full shrink-0 flex-col overflow-y-auto border-b border-[#e8ece9] bg-[#fcfdfc] p-4 sm:h-full sm:max-h-none sm:min-h-0 sm:w-[220px] sm:border-b-0 sm:border-r sm:px-4 sm:py-3 md:w-[260px]">
				<div className="mb-2 flex items-center justify-between">
					<div>
						<p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#758078]">
							Plans
						</p>
					</div>
					<button
						aria-label="Billing information"
						className="rounded-full p-2 text-[#88938b] transition hover:bg-[#edf3ef] hover:text-[#16834b]"
					>
						<CircleHelp size={16} />
					</button>
				</div>
				<PricingPlans customerId={customer?.internalId ?? ""} />
				<button className="mt-auto flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-lg border border-[#e0e6e1] bg-white text-xs font-medium text-[#49544c] transition hover:bg-[#f4f8f5]">
					<CreditCard size={14} /> Manage billing
				</button>
			</aside>
			<section className="flex min-h-0 min-w-0 flex-1 flex-col">
				<div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-5 sm:px-7 sm:py-7">
					{messages.map((message, index) =>
						message.role === "alert" ? (
							<div
								key={index}
								role="alert"
								className="mx-auto max-w-md rounded-xl border border-[#f1d8d8] bg-[#fff8f8] px-4 py-3 text-center text-sm leading-6 text-[#b34d4d]"
							>
								{message.text}
								{activePlan?.id === "free" &&
									customer && (
										<button
											onClick={() =>
												upgrade(
													{
														customerId:
															customer?.internalId,
														planId: "pro",
													},
												)
											}
											className="ml-1 font-semibold underline underline-offset-2"
										>
											Upgrade to Pro
										</button>
									)}
							</div>
						) : (
							<div
								key={index}
								className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
							>
								<div
									className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-6 sm:max-w-[76%] ${message.role === "user" ? "rounded-br-md bg-[#e8f5ed] text-[#254b34]" : "rounded-bl-md border border-[#edf0ed] bg-[#f7f9f7] text-[#525e56]"}`}
								>
									{message.role ===
										"assistant" && (
										<div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#218149]">
											<Sparkles
												size={
													12
												}
											/>{" "}
											Fact
										</div>
									)}
									{message.text}
								</div>
							</div>
						),
					)}
				</div>
				<form
					onSubmit={sendMessage}
					className="border-t border-[#e8ece9] bg-white p-4 sm:px-7 sm:py-5"
				>
					<div className="flex items-center gap-3 rounded-xl border border-[#dfe6e1] bg-[#fcfdfc] p-1.5 pl-4 transition focus-within:border-[#89c69d] focus-within:ring-4 focus-within:ring-[#e9f6ed]">
						<label
							htmlFor="chat-message"
							className="sr-only"
						>
							Your message
						</label>
						<input
							id="chat-message"
							value={input}
							onChange={(event) =>
								setInput(event.target.value)
							}
							placeholder={
								exhausted
									? "Upgrade to continue…"
									: "Ask anything, or just say hi…"
							}
							autoComplete="off"
							spellCheck="false"
							className="min-w-0 flex-1 bg-transparent py-2 text-sm text-[#26332a] outline-none placeholder:text-[#9ca69f]"
						/>
						<span className="hidden items-center gap-1.5 border-r border-[#e5eae6] pr-3 text-[11px] text-[#828d85] sm:flex">
							<span
								className={`h-2 w-2 rounded-full ${exhausted ? "bg-[#d57676]" : "bg-[#39a765]"}`}
							/>
							{remaining}/{funfact.limit}
						</span>
						<button
							type="submit"
							disabled={!input.trim()}
							aria-label="Send message"
							className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#16834b] text-white transition hover:bg-[#116c3d] disabled:cursor-not-allowed disabled:bg-[#dce7df] disabled:text-[#9ba79f]"
						>
							<ArrowUp size={17} />
						</button>
					</div>
				</form>
			</section>
		</>
	);
}

function PricingPlans({ customerId }: { customerId: string }) {
	const { data } = useCustomer();
	const { mutate } = useSubscribe();

	const activePlan = data.plan;

	return (
		<div className="grid grid-cols-2 gap-2 sm:grid-cols-1 sm:gap-2">
			{plans.map((plan) => {
				const active = plan.id === activePlan?.id;
				const isFree = (plan.price?.amount ?? 0) === 0;

				let direction: "upgrade" | "downgrade" | "new" = "new";

				if (
					(plan?.price?.amount ?? 0) >
					(activePlan?.amount ?? 0)
				) {
					direction = "upgrade";
				} else if (
					(plan?.price?.amount ?? 0) <
					(activePlan?.amount ?? 0)
				) {
					direction = "downgrade";
				} else {
					direction = "new";
				}

				return (
					<div
						key={plan.id}
						className={`rounded-xl border p-3 transition ${active ? "border-[#8dc9a3] bg-[#f2faf5] shadow-[0_2px_8px_rgba(30,112,62,0.06)]" : "border-[#e2e8e3] bg-white hover:border-[#b9d8c3]"}`}
					>
						<div className="flex items-center justify-between">
							<h2 className="text-sm font-semibold">
								{plan.name}
							</h2>
							<span className="text-xs text-[#7e8981]">
								{isFree
									? "$0"
									: `$${
											plan.price
												?.amount as number
										}/${plan.price?.interval}`}
							</span>
						</div>

						{/* Improve this, you may use appropriate lucide icons */}
						{plan.includes.map((feature) => (
							<p
								key={feature.id}
								className="mt-1 text-xs flex items-center text-[#78837c]"
							>
								{feature.id} /{"  "}
								{feature.limit &&
								feature.limit ===
									"unlimited" ? (
									<>unlimited</>
								) : feature.limit ? (
									feature.limit
								) : (
									<>boolean</>
								)}
							</p>
						))}
						<button
							onClick={() => {
								if (!customerId.length) return;

								mutate({
									customerId,
									planId: plan.id,
								});
							}}
							disabled={active}
							className={`mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border text-xs font-medium transition ${active ? "cursor-default border-[#deebe1] bg-white text-[#388052]" : "border-[#dce4de] bg-white text-[#243129] hover:border-[#16834b] hover:bg-[#f1faf4]"}`}
						>
							{active && (
								<>
									<Check size={13} />{" "}
									Current plan
								</>
							)}

							{direction === "upgrade" && (
								<>
									Upgrade to {plan.name}{" "}
									<Zap size={13} />
								</>
							)}

							{direction === "downgrade" && (
								<>
									Downgrade to {plan.name}{" "}
									<Zap size={13} />
								</>
							)}

							{direction === "new" && !active && (
								<>
									Subscribe to {plan.name}{" "}
									<Zap size={13} />
								</>
							)}
						</button>
					</div>
				);
			})}
		</div>
	);
}
