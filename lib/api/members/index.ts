/** Members and invitations (SET-06, ONB-03): interface, http + mock adapters; hooks in `./hooks`. */
import { byMode } from "@/lib/api/setup/adapter";
import { membersHttp } from "./http";
import { membersMock } from "./mock";

export type * from "./api";
export * from "./logic";
export { membersHttp, membersMock };
export const membersApi = byMode({ mock: membersMock, http: membersHttp });
