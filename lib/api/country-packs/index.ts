/** Country packs (SET-11): interface, http + mock adapters; hooks in `./hooks`, parameter logic in `./logic`. */
import { byMode } from "@/lib/api/setup/adapter";
import { countryPacksHttp } from "./http";
import { countryPacksMock } from "./mock";

export type * from "./api";
export * from "./logic";
export { countryPacksHttp, countryPacksMock };
export const countryPacksApi = byMode({ mock: countryPacksMock, http: countryPacksHttp });
