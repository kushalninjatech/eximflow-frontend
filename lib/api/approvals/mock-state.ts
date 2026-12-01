/**
 * Compatibility path for code outside this module that still drives the pre-contract approvals mock
 * (nav counts in `lib/api/me`, correction requests from Document review). Stage 2 points these at the new
 * mock store (`./mock/state`) when the Approvals 2.0 screens replace the legacy ones.
 */
export * from "./legacy/mock-state";
