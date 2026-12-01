/** Message templates (MSG-02): interface, http + mock adapters; hooks in `./hooks`, merge logic in `./logic`. */
import { byMode } from "@/lib/api/setup/adapter";
import { messageTemplatesHttp } from "./http";
import { messageTemplatesMock } from "./mock";

export type * from "./api";
export * from "./logic";
export { messageTemplatesHttp, messageTemplatesMock };
export const messageTemplatesApi = byMode({ mock: messageTemplatesMock, http: messageTemplatesHttp });
