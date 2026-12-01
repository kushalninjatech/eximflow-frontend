/** Integrations (SET-13, ONB-05): interface, http + mock adapters; hooks in `./hooks`. Legacy screens use `./legacy`. */
import { byMode } from "@/lib/api/setup/adapter";
import { integrationsHttp } from "./http";
import { integrationsMock } from "./mock";

export type * from "./api";
export * from "./logic";
export { integrationsHttp, integrationsMock };
export const integrationsApi = byMode({ mock: integrationsMock, http: integrationsHttp });
