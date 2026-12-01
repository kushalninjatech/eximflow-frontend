/**
 * Bank submissions (BNK-01…BNK-05, LC-03f): interface, adapters, hooks and pure logic.
 * Screens import the hooks and the logic; nothing calls the adapters directly.
 */
export type * from "./types";
export { BANK_ROUTES, BANK_STATUSES, DRAWN_STATUSES, FACILITY_KINDS, LIVE_SUBMISSION_STATUSES, OPEN_DISCREPANCY_STATUSES, OPEN_DRAWING_STATUSES, TERMINAL_SUBMISSION_STATUSES } from "./types";
export type { BankSubmissionsApi } from "./api";
export { bankSubmissionsApi } from "./adapter";
export { bankSubmissionsHttp } from "./http";
export { bankSubmissionsMock, readSubmission, registerBankSubmissionMockOps } from "./mock";
export * from "./hooks";
export * from "./logic";
