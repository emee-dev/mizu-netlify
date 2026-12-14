import { LoaderCircle } from "lucide-react";

export function AuthLoadingState() {
	return (
		<div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-muted-foreground">
			<LoaderCircle
				aria-hidden="true"
				className="size-6 animate-spin motion-reduce:animate-none"
			/>
			<p className="text-sm">Checking your session…</p>
		</div>
	);
}
