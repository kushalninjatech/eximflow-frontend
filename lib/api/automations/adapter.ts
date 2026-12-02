import { modeSwitch } from "@/lib/api/autonomy/shared";
import { registerAutonomyStream } from "@/lib/api/autonomy/keys";
import type { AutomationsApi } from "./api";
import { httpAutomationsApi } from "./http";
import { mockAutomationsApi } from "./mock/adapter";
import { registerAutomationsMockOps } from "./mock/register";

registerAutomationsMockOps();
registerAutonomyStream();

export const automationsApi: AutomationsApi = modeSwitch(mockAutomationsApi, httpAutomationsApi);
