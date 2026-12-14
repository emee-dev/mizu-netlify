import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { mizuClient } from "#/lib/mizuClient";
import { useTrackUsage } from "./use-billing";
import { queryKeys } from "#/lib/utils";

export const useFunfactFeature = (customerId?: string | null) => {
	const { data, ...result } = useQuery({
		queryKey: queryKeys.useFunFact(),
		queryFn: () =>
			mizuClient.check({
				customerId: customerId as string,
				featureId: "messages",
			}),
		enabled: !!customerId,
		initialData: {
			allowed: false,
			limit: 0,
			balance: 0,
			unlimited: false,
		},
	});

	return { ...result, funfact: data };
};

export const useSendMessage = (
	sendText: () => Promise<void>,
	customerId?: string | null,
) => {
	const qc = useQueryClient();
	const { track } = useTrackUsage();

	return useMutation({
		mutationKey: queryKeys.useSendMessage(),
		mutationFn: sendText,
		onSuccess() {
			if (!customerId) return;

			track(
				{ featureId: "messages", amount: 1, customerId },
				{
					onSettled(result) {
						if (!result?.success) return;

						qc.invalidateQueries({
							queryKey: queryKeys.useFunFact(),
						});
					},
				},
			);
		},
	});
};
