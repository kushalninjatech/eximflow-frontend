/** Document templates (TPL-01, TPL-02): interface, http + mock adapters; hooks in `./hooks`. */
import { byMode } from "@/lib/api/setup/adapter";
import { documentTemplatesHttp } from "./http";
import { documentTemplatesMock } from "./mock";

export type * from "./api";
export * from "./logic";
export { documentTemplatesHttp, documentTemplatesMock };
export const documentTemplatesApi = byMode({ mock: documentTemplatesMock, http: documentTemplatesHttp });
