/** Imports (IMX-01, IMX-02, ONB-04): interface, http + mock adapters; hooks in `./hooks`, wizard logic in `./logic`. */
import { byMode } from "@/lib/api/setup/adapter";
import { importsHttp } from "./http";
import { importsMock } from "./mock";

export type * from "./api";
export * from "./logic";
export { SAMPLE_PARTIES_CSV } from "./fixtures";
export { importsHttp, importsMock };
export const importsApi = byMode({ mock: importsMock, http: importsHttp });
