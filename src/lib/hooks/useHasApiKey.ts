import { useSyncExternalStore } from "react";
import { getApiKey, subscribeApiKey } from "../storage/apiKey";

export const useHasApiKey = () => useSyncExternalStore(subscribeApiKey, () => Boolean(getApiKey()), () => false);
