/**
 * Memory (AI-07, plan §6.10): facts, preferences and procedures the AI learned, for a person to confirm or reject.
 *
 *   import { useMemoryReview, useConfirmMemory } from "@/lib/api/memory";
 *   import { groupForReview, canDecide } from "@/lib/api/memory/logic";
 */
export type * from "./types";
export type { MemoryApi } from "./api";
export { memoryApi } from "./adapter";
export { httpMemoryApi } from "./http";
export { mockMemoryApi } from "./mock/adapter";
export { resetMemoryMock, onMemoryDecided } from "./mock/state";
export { MEMORY_IDS } from "./mock/fixtures";
export { memoryKeys, registerMemoryStream } from "./keys";
export * from "./hooks";
