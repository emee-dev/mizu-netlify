import { useContext } from "react";
import { PollingContext, type BeforeStart } from "@/components/provider";

export function usePolling(
	/* 
	createWorker: () => Worker, */
	{ onBeforeStart }: { onBeforeStart?: BeforeStart } = {},
) {
	const context = useContext(PollingContext);
	if (!context)
		throw new Error("usePolling must be used inside PollingProvider");

	return {
		isPolling: context.isPolling,
		start: () =>
			context.start(() => {
				return new Worker("../../worker.ts");
			}, onBeforeStart),
		stop: context.stop,
	};
}
