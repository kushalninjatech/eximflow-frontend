/** Security (SET-15): workspace sign-in policy and my sessions (every endpoint `// MOCK:`; Clerk is the real source for sessions). */
import { byMode } from "@/lib/api/setup/adapter";
import { securityHttp } from "./http";
import { securityMock } from "./mock";

export type * from "./api";
export * from "./logic";
export { securityHttp, securityMock };
export const securityApi = byMode({ mock: securityMock, http: securityHttp });
