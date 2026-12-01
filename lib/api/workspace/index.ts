/** Workspace / company (SET-02, ONB-01, SET-17, IMX-04): interface, http + mock adapters; hooks in `./hooks`. */
import { byMode } from "@/lib/api/setup/adapter";
import { workspaceHttp } from "./http";
import { workspaceMock } from "./mock";

export type * from "./api";
export * from "./logic";
export { workspaceHttp, workspaceMock };
export const workspaceApi = byMode({ mock: workspaceMock, http: workspaceHttp });
