import { callOp } from "@/lib/api/core/ops";
import { registerMeMocks } from "@/lib/api/me/mock";
import { runMock } from "@/lib/api/autonomy/shared";
import type { AutomationsApi } from "../api";
import { listAutomations } from "./state";

export const mockAutomationsApi: AutomationsApi = {
  list: () => runMock(() => listAutomations()),
  // The AI switches live in the /me mock (F0 core), so pausing here is what `useAiFeature` reads everywhere.
  setPaused: (key, paused) => {
    registerMeMocks();
    return callOp("set_ai_feature", { path: { key }, body: { enabled: !paused } });
  },
};
