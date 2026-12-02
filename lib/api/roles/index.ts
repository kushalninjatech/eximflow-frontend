/** Roles and permissions (SET-07): fixed roles from `GET /roles`, custom roles (P1, mock). Hooks in `./hooks`. */
import { byMode } from "@/lib/api/setup/adapter";
import { rolesHttp } from "./http";
import { rolesMock } from "./mock";

export type * from "./api";
export * from "./logic";
export { rolesHttp, rolesMock };
export const rolesApi = byMode({ mock: rolesMock, http: rolesHttp });
