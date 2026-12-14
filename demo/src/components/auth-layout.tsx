export function AuthLayout({ children }: { children: React.ReactNode }) {
	return (
		<div className="flex min-h-svhx w-full items-center justify-center pt-6 md:p-16">
			<div className="w-full max-w-sm">{children}</div>
		</div>
	);
}
