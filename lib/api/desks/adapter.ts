import { modeSwitch } from "@/lib/api/autonomy/shared";
import type { DesksApi } from "./api";
import { httpDesksApi } from "./http";
import { mockDesksApi } from "./mock/adapter";
import { registerDesksStream } from "./keys";

registerDesksStream();

export const desksApi: DesksApi = modeSwitch(mockDesksApi, httpDesksApi);
