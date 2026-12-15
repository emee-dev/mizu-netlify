import { free, pro, ultra } from "./plans";

export { cn } from "cn";

export const CREDENTAIL_DEMO_KEY = "demo-credentials";

export const isLocal = (process.env?.ON_MY_LOCAL_MACHINE ?? "")?.length >= 1;
export const DATABASE_URL = process.env.DATABASE_URL;

export const urls = {
	baseUrl: process.env.MOCK_STRIPE_BASEURL,
	webhookURL: process.env.MOCK_STRIPE_WEBHOOK_URL,
};

export const sessionKey = "mizu_session";
export const sessionDuration = 60 * 60 * 24 * 30;

export const plans = [free, pro, ultra];

export const queryKeys = {
	useAuth: () => ["use-auth"],
	useLogin: () => ["use-log-in"],
	useLogOut: () => ["use-log-out"],
	useRegister: () => ["use-register"],

	useCustomer: () => ["use-customer"],
	useFunFact: () => ["use-fun-fact"],
	useSendMessage: () => ["use-send-message"],
	useBooleanFeature: (featureId: string) => ["use-boolean", featureId],
	useReset: () => ["reset"],
};
