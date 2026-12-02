import { defineMockOp } from "@/lib/api/core/ops";
import { mockAutomationsApi as m } from "./adapter";

let registered = false;

export function registerAutomationsMockOps(): void {
  if (registered) return;
  registered = true;
  defineMockOp("list_automations", () => m.list());
}
