import { CREDENTAIL_DEMO_KEY } from "./utils";

export type Credentials = {
	name: string;
	email: string;
	password: string;
};

const FIRST_NAMES = [
	"Harrison",
	"Ada",
	"Grace",
	"Miles",
	"Nora",
	"Theo",
	"Iris",
	"Felix",
];
const LAST_NAMES = [
	"Wells",
	"Carter",
	"Hayes",
	"Brooks",
	"Reed",
	"Sutton",
	"Lane",
	"Porter",
];

function randomInt(max: number) {
	return crypto.getRandomValues(new Uint32Array(1))[0] % max;
}

function pick(list: string[]) {
	return list[randomInt(list.length)];
}

// getRandomValues also works over plain http (e.g. a LAN IP), unlike randomUUID
function randomHex(bytes: number) {
	return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) =>
		b.toString(16).padStart(2, "0"),
	).join("");
}

export function generateCredentials(): Credentials {
	const first = pick(FIRST_NAMES);
	const last = pick(LAST_NAMES);
	const id = randomHex(4);

	return {
		name: `${first} ${last}`,
		email: `${first}.${last}.${id}@gmail.com`.toLowerCase(),
		password: `Demo-${randomHex(8)}`,
	};
}

export function loadCredentials(): Credentials | null {
	try {
		const saved = localStorage.getItem(CREDENTAIL_DEMO_KEY);
		return saved ? (JSON.parse(saved) as Credentials) : null;
	} catch {
		return null;
	}
}

export function saveCredentials(credentials: Credentials) {
	try {
		localStorage.setItem(
			CREDENTAIL_DEMO_KEY,
			JSON.stringify(credentials),
		);
	} catch {
		// Storage blocked or full: auth still works, just without prefill
	}
}

export function resetCredential() {
	try {
		localStorage.removeItem(CREDENTAIL_DEMO_KEY);
	} catch {
		// Storage blocked or full: auth still works, just without prefill
	}
}
