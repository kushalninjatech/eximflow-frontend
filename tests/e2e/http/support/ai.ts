/** AI-off runs: switch every AI feature off for a workspace, and put it back afterwards. */
import { api, type ApiClientOptions } from "./api";
import type { Workspace } from "./workspaces";

/**
 * `PUT /ai/features/all` off for the workspace (as its owner). Returns the teardown that restores the workspace's
 * previous setting (`on`, `shadow` or `off`):
 *
 *   let restoreAi: () => Promise<void>;
 *   test.beforeAll(async () => { restoreAi = await aiOff("meridian"); });
 *   test.afterAll(async () => { await restoreAi(); });
 */
export async function aiOff(workspace: Workspace, options?: ApiClientOptions): Promise<() => Promise<void>> {
  const owner = api(workspace, "owner", options);
  const before = await owner.get("/ai/features");
  await owner.put("/ai/features/{key}", { path: { key: "all" }, body: { enabled: false } });
  return async () => {
    await owner.put("/ai/features/{key}", { path: { key: "all" }, body: { mode: before.workspace_mode } });
  };
}
