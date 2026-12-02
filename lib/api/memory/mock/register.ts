/**
 * Registers the memory mock behind the typed operations. `confirm_memory` / `reject_memory` are also registered
 * by the parties module (party facts, PTY-12); whichever loads first keeps them, so both screens keep working.
 */
import { defineMockOp, hasMockOp } from "@/lib/api/core/ops";
import { mockMemoryApi as m } from "./adapter";

let registered = false;

export function registerMemoryMockOps(): void {
  if (registered) return;
  registered = true;
  defineMockOp("list_memory", ({ query = {} }) => m.list(query as never, { cursor: query?.cursor, limit: query?.limit ?? undefined }));
  defineMockOp("get_memory", ({ path }) => m.get(path!.memory_id));
  if (!hasMockOp("confirm_memory")) defineMockOp("confirm_memory", ({ path, body }) => m.confirm(path!.memory_id, body?.note));
  if (!hasMockOp("reject_memory")) defineMockOp("reject_memory", ({ path, body }) => m.reject(path!.memory_id, body?.note));
}
