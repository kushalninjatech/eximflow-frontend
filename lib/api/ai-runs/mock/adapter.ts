import { runMock } from "@/lib/api/autonomy/shared";
import type { AiRunsApi } from "../api";
import * as s from "./state";

export const mockAiRunsApi: AiRunsApi = {
  list: (f = {}, opts = {}) => runMock(() => s.listRuns(f, opts.cursor, opts.limit)),
  get: (id) => runMock(() => s.getRun(id)),
  activity: (type, id, opts = {}) => runMock(() => s.activityFor(type, id, opts.cursor, opts.limit)),
};
