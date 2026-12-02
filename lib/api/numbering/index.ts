/** Numbering series (SET-09): interface, http + mock adapters; hooks in `./hooks`, template logic in `./logic`. */
import { byMode } from "@/lib/api/setup/adapter";
import { numberingHttp } from "./http";
import { numberingMock } from "./mock";

export type * from "./api";
export * from "./logic";
export { numberingHttp, numberingMock };
export const numberingApi = byMode({ mock: numberingMock, http: numberingHttp });
