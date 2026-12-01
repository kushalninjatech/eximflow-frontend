/** Exports (IMX-01, IMX-03): interface, http + mock adapters; hooks in `./hooks`. */
import { byMode } from "@/lib/api/setup/adapter";
import { exportsHttp } from "./http";
import { exportsMock } from "./mock";

export type * from "./api";
export * from "./logic";
export { exportsHttp, exportsMock };
export const exportsApi = byMode({ mock: exportsMock, http: exportsHttp });
