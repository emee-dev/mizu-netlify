import {
	type BooleanFeatures,
	type FeaturesIDs,
	mizuClient,
	type PlanIDs,
} from "#/lib/mizuClient";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "./use-auth";
import { queryKeys } from "#/lib/utils";

export function useCustomer() {
	const { user, isAuthenticated } = useAuth();
	const mizuCustomerId = user?.mizuInternalId as string;

	const enabled = isAuthenticated && mizuCustomerId.length > 0;

	return useQuery({
		queryKey: queryKeys.useCustomer(),
		queryFn: async () => {
			return mizuClient.getCustomer({
				customerId: mizuCustomerId,
			});
		},
		enabled,
		initialData: {
			customer: null,
			plan: null,
			subscription: null,
		},
	});
}

export const useBooleanFeature = (
	featureId: BooleanFeatures,
	customerId?: string | undefined,
) => {
	return useQuery({
		queryKey: queryKeys.useBooleanFeature(featureId),
		queryFn: () =>
			mizuClient.check({
				featureId,
				customerId: customerId as string,
			}),
		enabled: !!customerId,
		initialData: {
			allowed: false,
			balance: 0,
			limit: 0,
			unlimited: false,
		},
	});
};

export const useTrackUsage = () => {
	const { mutate, ...result } = useMutation({
		mutationKey: [],
		mutationFn: async (args: {
			amount: number;
			customerId: string;
			featureId: FeaturesIDs;
		}) => mizuClient.report(args),
	});

	return { ...result, track: mutate };
};

export const useSubscribe = () => {
	const qc = useQueryClient();

	return useMutation({
		mutationKey: [],
		mutationFn: (args: { customerId: string; planId: PlanIDs }) =>
			mizuClient.subscribe({
				customerId: args.customerId,
				planId: args.planId,
				provider: "stripe",
			}),
		onSuccess(result) {
			// There are no redirects for freemium subscriptions
			qc.invalidateQueries({
				queryKey: queryKeys.useCustomer(),
			});

			qc.invalidateQueries({
				queryKey: queryKeys.useFunFact(),
			});

			if (!result?.checkout_url?.length) return;

			window.open(
				result.checkout_url,
				"_blank",
				"noopener,noreferrer",
			);
		},
	});
};

export const useUpGrade = () => {
	const { mutate, ...result } = useSubscribe();
	return { ...result, upgrade: mutate };
};
