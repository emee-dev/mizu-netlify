import { Button } from "#/components/ui/button";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "#/components/ui/tooltip";
import { mizuClient } from "#/lib/mizuClient";
import { useMutation } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";

export function RefreshProvider() {
	const { mutate: handlePoll, isPending: isPolling } = useMutation({
		mutationKey: ["polling"],
		mutationFn: () => mizuClient.stripe.poll(),
	});

	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<Button
					size="sm"
					variant="outline"
					onClick={() => handlePoll()}
					disabled={isPolling}
					className="font-sans"
				>
					<RefreshCw
						aria-hidden="true"
						className={
							isPolling
								? "animate-spin motion-reduce:animate-none"
								: undefined
						}
					/>
					{isPolling ? "Syncing…" : "Sync"}
				</Button>
			</TooltipTrigger>
			<TooltipContent side="left">
				<p>Refresh billing provider state</p>
			</TooltipContent>
		</Tooltip>
	);
}
