/** Registers the autonomy mock behind the generic typed operations (`callOp`, `useOp`) for code outside this module. */
import { defineMockOp } from "@/lib/api/core/ops";
import { mockAutonomyApi as m } from "./adapter";

let registered = false;

export function registerAutonomyMockOps(): void {
  if (registered) return;
  registered = true;
  defineMockOp("put_policy", ({ path, body }) => m.setPolicy(path!.key, body!));
  defineMockOp("list_autonomy_suggestions", () => m.suggestions());
}
