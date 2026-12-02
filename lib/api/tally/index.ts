/** Tally (TLY-01, at /integrations/tally): every endpoint is `// MOCK:` until backend wave B3A ships it. */
import { byMode } from "@/lib/api/setup/adapter";
import { tallyHttp } from "./http";
import { tallyMock } from "./mock";

export type * from "./api";
export * from "./logic";
export { tallyHttp, tallyMock };
export const tallyApi = byMode({ mock: tallyMock, http: tallyHttp });
