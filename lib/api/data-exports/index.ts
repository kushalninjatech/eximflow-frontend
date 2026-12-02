/**
 * Export history and jobs for Settings › Data (IMX-01, IMX-03). F0 patterns owns `lib/api/exports` (the export
 * button + its mock store); this domain adds the IMX-01 history hooks and helpers on the same operations.
 */
import { byMode } from "@/lib/api/setup/adapter";
import { exportsHttp } from "./http";
import { exportsMock } from "./mock";

export type * from "./api";
export * from "./logic";
export { exportsHttp, exportsMock };
export const exportsApi = byMode({ mock: exportsMock, http: exportsHttp });
