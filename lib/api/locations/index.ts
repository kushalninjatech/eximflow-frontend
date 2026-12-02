/** Branches and locations (SET-05, P1; every endpoint is `// MOCK:` until the backend ships them). */
import { byMode } from "@/lib/api/setup/adapter";
import { locationsHttp } from "./http";
import { locationsMock } from "./mock";

export type * from "./api";
export * from "./logic";
export { locationsHttp, locationsMock };
export const locationsApi = byMode({ mock: locationsMock, http: locationsHttp });
