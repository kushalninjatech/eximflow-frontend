import { runMock } from "@/lib/api/autonomy/shared";
import type { MemoryApi } from "../api";
import * as s from "./state";

export const mockMemoryApi: MemoryApi = {
  list: (filters = {}, opts = {}) => runMock(() => s.listMemory(filters, opts.cursor, opts.limit)),
  get: (id) => runMock(() => s.getMemory(id)),
  confirm: (id, note) => runMock(() => s.decideMemory(id, true, note)),
  reject: (id, note) => runMock(() => s.decideMemory(id, false, note)),
};
