"use client";

import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useRef,
	useState,
} from "react";

export type BeforeStart = () => void | Promise<void>;

type PollingContextValue = {
	isPolling: boolean;
	start: (createWorker: () => Worker, onBeforeStart?: BeforeStart) => Promise<void>;
	stop: () => void;
};

export const PollingContext = createContext<PollingContextValue | null>(null);

export const createPollingWorker = () =>
	new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });

// Mount once, above your router/pages, so navigation doesn't unmount it
export function PollingProvider({
	children,
	url = "/api/mizu/stripe/poll",
	intervalMs = 60_000,
}: {
	children: ReactNode;
	url?: string;
	intervalMs?: number;
}) {
	const [isPolling, setIsPolling] = useState(false);
	const workerRef = useRef<Worker | null>(null);
	const startingRef = useRef<symbol | null>(null);

	const stop = useCallback(() => {
		startingRef.current = null; // cancels a start that is still preparing
		workerRef.current?.terminate();
		workerRef.current = null;
		setIsPolling(false);
	}, []);

	const start = useCallback<PollingContextValue["start"]>(
		async (createWorker, onBeforeStart) => {
			if (workerRef.current || startingRef.current) return;

			const attempt = Symbol();
			startingRef.current = attempt;
			try {
				await onBeforeStart?.();
				if (startingRef.current !== attempt) return;

				const worker = createWorker();
				worker.postMessage({ url, intervalMs });
				workerRef.current = worker;
				setIsPolling(true);
			} finally {
				if (startingRef.current === attempt) startingRef.current = null;
			}
		},
		[url, intervalMs],
	);

	// end when the user leaves the site (or the provider unmounts)
	useEffect(() => {
		window.addEventListener("pagehide", stop);
		return () => {
			window.removeEventListener("pagehide", stop);
			stop();
		};
	}, [stop]);

	return (
		<PollingContext.Provider value={{ isPolling, start, stop }}>
			{children}
		</PollingContext.Provider>
	);
}
