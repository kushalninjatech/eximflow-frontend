/**
 * Rule packs (SET-12, ONB-06), document checks and AI rule suggestions (AI-08): interface, http + mock
 * adapters; hooks in `./hooks`; the required-documents engine and editor helpers in `./logic`.
 * The pre-rework screens still use `./legacy` until stage 2 replaces them.
 */
import { byMode } from "@/lib/api/setup/adapter";
import { rulePacksHttp } from "./http";
import { rulePacksMock } from "./mock";

export type * from "./api";
export * from "./logic";
export { rulePacksHttp, rulePacksMock };
export const rulePacksApi = byMode({ mock: rulePacksMock, http: rulePacksHttp });
