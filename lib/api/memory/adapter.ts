import { modeSwitch } from "@/lib/api/autonomy/shared";
import type { MemoryApi } from "./api";
import { httpMemoryApi } from "./http";
import { mockMemoryApi } from "./mock/adapter";
import { registerMemoryMockOps } from "./mock/register";
import { registerMemoryStream } from "./keys";

registerMemoryMockOps();
registerMemoryStream();

export const memoryApi: MemoryApi = modeSwitch(mockMemoryApi, httpMemoryApi);
