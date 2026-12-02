/**
 * Regulatory watch: AI reads regulators' notices and proposes country-pack updates with sources (verbatim quotes)
 * and a diff; a person approves to apply. AI never edits a pack.
 */
export type * from "./types";
export * from "./logic";
export { regulatoryWatchApi, httpRegulatoryWatch, mockRegulatoryWatch, type RegulatoryWatchApi } from "./api";
export * from "./hooks";
export { resetRegulatoryWatchMock } from "./mock";
