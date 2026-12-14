import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

type AuthCardProps = {
	title: string;
	description: string;
	children: React.ReactNode;
	className?: string;
};

export function AuthCard({
	title,
	description,
	children,
	className,
}: AuthCardProps) {
	return (
		<div className={cn("flex flex-col gap-6", className)}>
			<Card>
				<CardHeader>
					<CardTitle>{title}</CardTitle>
					<CardDescription>{description}</CardDescription>
				</CardHeader>
				<CardContent>{children}</CardContent>
			</Card>
		</div>
	);
}
