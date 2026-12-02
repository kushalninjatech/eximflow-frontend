/**
 * Desks (plan §6.5; AI-10 next steps, AI-11 case view): what each desk is working on, plans with steps, turns,
 * pause/resume/run now, and off/shadow/on.
 */
export type * from "./types";
export type { DesksApi } from "./api";
export { desksApi } from "./adapter";
export { httpDesksApi } from "./http";
export { mockDesksApi } from "./mock/adapter";
export { resetDesksMock } from "./mock/state";
export { desksKeys, registerDesksStream } from "./keys";
export * from "./logic";
export * from "./hooks";
