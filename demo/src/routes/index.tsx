import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import {
	ArrowUp,
	Check,
	ChevronDown,
	CircleHelp,
	CreditCard,
	Globe2,
	Sparkles,
	Zap,
} from "lucide-react";

export const Route = createFileRoute("/")({ component: Component });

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

const plans = [
	{ name: "Free", price: "$0", allowance: 2, detail: "2 messages / demo" },
	{
		name: "Pro",
		price: "$19",
		allowance: 10,
		detail: "10 messages / demo",
	},
];

type Message = { role: "user" | "assistant" | "alert"; text: string };

function Component() {
	const [plan, setPlan] = useState("Free");
	const [used, setUsed] = useState(0);
	const [input, setInput] = useState("");
	const [messages, setMessages] = useState<Message[]>([
		{
			role: "assistant",
			text: "Welcome to Netlify Field Notes. Send me anything and I’ll reply with a fresh fact about the platform.",
		},
	]);
	const [deck, setDeck] = useState<number[]>([]);
	const [billingOpen, setBillingOpen] = useState(false);
	const allowance =
		plans.find((item) => item.name === plan)?.allowance ?? 2;

	function sendMessage(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const text = input.trim();
		if (!text) return;
		if (used >= allowance) {
			setMessages((current) => [
				...current,
				{ role: "user", text },
				{
					role: "alert",
					text: `You’ve used all ${allowance} ${plan} messages. Upgrade to Pro to keep exploring Netlify facts.`,
				},
			]);
			setInput("");
			return;
		}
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
		setUsed((count) => count + 1);
		setMessages((current) => [
			...current,
			{ role: "user", text },
			{ role: "assistant", text: facts[factIndex] },
		]);
		setInput("");
	}

	function upgrade() {
		setPlan("Pro");
		setUsed(0);
		setMessages((current) => [
			...current,
			{
				role: "assistant",
				text: "You’re on Pro! Your demo now has 10 messages. Ask away.",
			},
		]);
	}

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
						netlify-fun-facts.demo
					</div>
					<span className="hidden w-10 sm:block" />
				</div>
				<header className="flex h-14 shrink-0 items-center justify-between border-b border-[#e8ece9] px-5 sm:px-7">
					<div className="flex items-center gap-2">
						<div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#e8f5ed] text-[#16834b]">
							<Sparkles size={15} />
						</div>
						<span className="font-semibold tracking-[-0.02em]">
							Netlify Field Notes
						</span>
						<span className="rounded-full bg-[#eff7f1] px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#25804b]">
							{plan}
						</span>
					</div>
					<div className="flex items-center gap-2 text-sm text-[#69756e]">
						<Globe2 size={15} />
						<span className="hidden sm:inline">
							20 facts, shuffled
						</span>
					</div>
				</header>
				<div className="flex min-h-0 flex-1 flex-col sm:flex-row">
					<aside className="flex max-h-[38%] w-full shrink-0 flex-col overflow-y-auto border-b border-[#e8ece9] bg-[#fcfdfc] p-4 sm:h-full sm:max-h-none sm:min-h-0 sm:w-[220px] sm:border-b-0 sm:border-r sm:px-4 sm:py-3 md:w-[260px]">
						<div className="mb-2 flex items-center justify-between">
							<div>
								<p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#758078]">
									Your plan
								</p>
								<p className="mt-1 text-xs text-[#9aa39d]">
									Pick your message limit
								</p>
							</div>
							<button
								onClick={() =>
									setBillingOpen(true)
								}
								aria-label="Billing information"
								className="rounded-full p-2 text-[#88938b] transition hover:bg-[#edf3ef] hover:text-[#16834b]"
							>
								<CircleHelp size={16} />
							</button>
						</div>
						<div className="grid grid-cols-2 gap-2 sm:grid-cols-1 sm:gap-2">
							{plans.map((item) => {
								const active =
									plan === item.name;
								return (
									<article
										key={item.name}
										className={`rounded-xl border p-3 transition ${active ? "border-[#8dc9a3] bg-[#f2faf5] shadow-[0_2px_8px_rgba(30,112,62,0.06)]" : "border-[#e2e8e3] bg-white hover:border-[#b9d8c3]"}`}
									>
										<div className="flex items-center justify-between">
											<h2 className="text-sm font-semibold">
												{
													item.name
												}
											</h2>
											<span className="text-xs text-[#7e8981]">
												{
													item.price
												}
												{item.name ===
													"Pro" && (
													<span className="text-[10px]">
														/mo
													</span>
												)}
											</span>
										</div>
										<p className="mt-1 text-xs text-[#78837c]">
											{item.detail}
										</p>
										<button
											onClick={() =>
												item.name ===
													"Pro" &&
												upgrade()
											}
											disabled={
												active
											}
											className={`mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border text-xs font-medium transition ${active ? "cursor-default border-[#deebe1] bg-white text-[#388052]" : "border-[#dce4de] bg-white text-[#243129] hover:border-[#16834b] hover:bg-[#f1faf4]"}`}
										>
											{active ? (
												<>
													<Check
														size={
															13
														}
													/>{" "}
													Current
													plan
												</>
											) : (
												<>
													Upgrade
													to
													Pro{" "}
													<Zap
														size={
															13
														}
													/>
												</>
											)}
										</button>
									</article>
								);
							})}
						</div>
						<button
							onClick={() => setBillingOpen(true)}
							className="mt-auto flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-lg border border-[#e0e6e1] bg-white text-xs font-medium text-[#49544c] transition hover:bg-[#f4f8f5]"
						>
							<CreditCard size={14} /> Manage
							billing
						</button>
					</aside>
					<section
						className="flex min-h-0 min-w-0 flex-1 flex-col"
						aria-label="Netlify facts chat"
					>
						<div className="flex items-center justify-between border-b border-[#eef1ef] px-5 py-3 sm:px-7">
							<div>
								<h1 className="text-sm font-semibold">
									Ask the internet, get a
									Netlify fact
								</h1>
								<p className="mt-0.5 text-xs text-[#8a948d]">
									Any message works. The
									facts come in a shuffled
									loop.
								</p>
							</div>
							<span className="flex items-center gap-1.5 text-[11px] text-[#748078]">
								<span className="h-1.5 w-1.5 rounded-full bg-[#25a45b]" />{" "}
								Ready
							</span>
						</div>
						<div
							className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-5 sm:px-7 sm:py-7"
							aria-live="polite"
						>
							{messages.map((message, index) =>
								message.role === "alert" ? (
									<div
										key={index}
										role="alert"
										className="mx-auto max-w-md rounded-xl border border-[#f1d8d8] bg-[#fff8f8] px-4 py-3 text-center text-sm leading-6 text-[#b34d4d]"
									>
										{message.text}
										{plan ===
											"Free" && (
											<button
												onClick={
													upgrade
												}
												className="ml-1 font-semibold underline underline-offset-2"
											>
												Upgrade
												to Pro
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
													Netlify
													fact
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
										setInput(
											event.target
												.value,
										)
									}
									placeholder={
										used >= allowance
											? "Upgrade to continue…"
											: "Ask anything, or just say hi…"
									}
									className="min-w-0 flex-1 bg-transparent py-2 text-sm text-[#26332a] outline-none placeholder:text-[#9ca69f]"
								/>
								<span className="hidden items-center gap-1.5 border-r border-[#e5eae6] pr-3 text-[11px] text-[#828d85] sm:flex">
									<span
										className={`h-2 w-2 rounded-full ${used >= allowance ? "bg-[#d57676]" : "bg-[#39a765]"}`}
									/>
									{used}/{allowance}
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
				</div>
			</section>
			{billingOpen && (
				<div
					className="fixed inset-0 z-20 flex items-center justify-center bg-[#17251d]/30 p-4"
					role="presentation"
					onClick={() => setBillingOpen(false)}
				>
					<section
						role="dialog"
						aria-modal="true"
						aria-labelledby="billing-title"
						onClick={(event) => event.stopPropagation()}
						className="w-full max-w-sm rounded-2xl border border-[#e2e8e3] bg-white p-6 shadow-xl"
					>
						<div className="mb-4 flex items-center justify-between">
							<div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#eff8f2] text-[#16834b]">
								<CreditCard size={17} />
							</div>
							<button
								onClick={() =>
									setBillingOpen(false)
								}
								className="rounded-lg p-2 text-[#758078] hover:bg-[#f2f5f3]"
								aria-label="Close billing dialog"
							>
								<ChevronDown size={18} />
							</button>
						</div>
						<h2
							id="billing-title"
							className="text-lg font-semibold"
						>
							Demo billing
						</h2>
						<p className="mt-2 text-sm leading-6 text-[#69756e]">
							This is a hackathon demo—no payment
							details are collected. Free includes 2
							messages, and Pro unlocks 10 messages
							per session.
						</p>
						<button
							onClick={() => {
								setBillingOpen(false);
								if (plan === "Free") upgrade();
							}}
							className="mt-5 flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#16834b] text-sm font-medium text-white transition hover:bg-[#116c3d]"
						>
							{plan === "Free"
								? "Unlock Pro demo"
								: "You’re on Pro"}{" "}
							{plan === "Free" && <Zap size={14} />}
						</button>
					</section>
				</div>
			)}
		</main>
	);
}
