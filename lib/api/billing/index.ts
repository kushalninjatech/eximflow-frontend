/** Billing and plan (SET-16): every endpoint `// MOCK:` until a billing provider is chosen. */
import { byMode } from "@/lib/api/setup/adapter";
import { billingHttp } from "./http";
import { billingMock } from "./mock";

export type * from "./api";
export * from "./logic";
export { billingHttp, billingMock };
export const billingApi = byMode({ mock: billingMock, http: billingHttp });
