/**
 * Automations (AI-06): each automation's stats, level, policies and pause switch. Policy writes and earned
 * autonomy are in `@/lib/api/autonomy` (useSetPolicy, useAutonomySuggestions).
 *
 * The pre-contract layer the current Automations screen uses lives in `./legacy` until stage 2 replaces it.
 */
export type * from "./types";
export type { AutomationsApi } from "./api";
export { automationsApi } from "./adapter";
export { httpAutomationsApi } from "./http";
export { mockAutomationsApi } from "./mock/adapter";
export * from "./logic";
export * from "./hooks";
