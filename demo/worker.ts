// Runs in a Web Worker. To stop polling, the page terminates the worker.
self.onmessage = (event: MessageEvent<{ url: string; intervalMs: number }>) => {
	self.onmessage = null; // start only once
	const { url, intervalMs } = event.data;
	let busy = false;

	const tick = async () => {
		if (busy) return; // don't overlap slow requests
		busy = true;
		try {
			await fetch(url);
		} catch (error) {
			console.error("Polling failed", error);
		} finally {
			busy = false;
		}
	};

	// Only one tab holds the lock. Others wait and take over when it closes.
	navigator.locks.request("mizu-polling", () => {
		tick();
		setInterval(tick, intervalMs);
		return new Promise<never>(() => {}); // hold until the worker is terminated
	});
};