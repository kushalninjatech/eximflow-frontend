import { modeSwitch } from "@/lib/api/autonomy/shared";
import type { AiRunsApi } from "./api";
import { httpAiRunsApi } from "./http";
import { mockAiRunsApi } from "./mock/adapter";
import { registerAiRunsStream } from "./keys";

registerAiRunsStream();

export const aiRunsApi: AiRunsApi = modeSwitch(mockAiRunsApi, httpAiRunsApi);
