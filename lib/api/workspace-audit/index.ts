/** Audit log (SET-14): interface, http + mock adapters; hooks in `./hooks`, filters and CSV in `./logic`. */
import { byMode } from "@/lib/api/setup/adapter";
import { auditHttp } from "./http";
import { auditMock } from "./mock";

export type * from "./api";
export * from "./logic";
export { auditHttp, auditMock };
export const auditApi = byMode({ mock: auditMock, http: auditHttp });
