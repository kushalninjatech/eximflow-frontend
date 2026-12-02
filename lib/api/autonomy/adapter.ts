/** The autonomy adapter screens' hooks call (http or mock per call). Importing it registers the mock and live-update rules. */
import { modeSwitch } from "./shared";
import type { AutonomyApi } from "./api";
import { httpAutonomyApi } from "./http";
import { mockAutonomyApi } from "./mock/adapter";
import { registerAutonomyMockOps } from "./mock/register";
import { registerAutonomyStream } from "./keys";

registerAutonomyMockOps();
registerAutonomyStream();

export const autonomyApi: AutonomyApi = modeSwitch(mockAutonomyApi, httpAutonomyApi);
