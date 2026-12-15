import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "#/components/ui/tooltip";
import { useLogOut } from "#/hooks/use-auth";
import { useBooleanFeature, useCustomer } from "#/hooks/use-billing";
import { resetDBFn } from "#/lib/auth/auth.functions";
import { resetCredential } from "#/lib/demo-creds";
import { queryKeys } from "#/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";

export function AvatarDropdown() {
	const q = useQueryClient();
	const { mutate } = useLogOut();
	const { data } = useCustomer();

	const reset = useMutation({
		mutationKey: queryKeys.useReset(),
		mutationFn: () => resetDBFn(),
		onSuccess() {
			resetCredential();

			q.invalidateQueries({
				queryKey: queryKeys.useAuth(),
			});
		},
	});

	const result = useBooleanFeature("moderator", data.customer?.internalId);
	const isAllowedToReset = result.data.allowed === true;

	return (
		<DropdownMenu>
			<DropdownMenuTrigger>
				<Button
					variant="ghost"
					size="icon"
					className="rounded-full"
				>
					<Avatar>
						<AvatarImage
							src="https://github.com/shadcn.png"
							alt="shadcn"
						/>
						<AvatarFallback>CN</AvatarFallback>
					</Avatar>
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent className="w-32">
				<DropdownMenuGroup>
					<Tooltip>
						<TooltipTrigger asChild>
							<div
								tabIndex={
									isAllowedToReset
										? undefined
										: 0
								}
							>
								<DropdownMenuItem
									variant="destructive"
									disabled={
										!isAllowedToReset
									}
									onClick={() =>
										reset.mutate()
									}
								>
									<RotateCcw aria-hidden="true" />
									Reset
								</DropdownMenuItem>
							</div>
						</TooltipTrigger>
						{!isAllowedToReset && (
							<TooltipContent side="left">
								Only moderators can reset
							</TooltipContent>
						)}
					</Tooltip>
				</DropdownMenuGroup>

				<DropdownMenuSeparator />
				<DropdownMenuGroup>
					<DropdownMenuItem onClick={() => mutate()}>
						Log out
					</DropdownMenuItem>
				</DropdownMenuGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
