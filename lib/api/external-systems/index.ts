/**
 * External systems: customers' AI clients on EximFlow's MCP server (grants and scopes), partners' MCP servers
 * (allow-listed read tools pinned by schema), buyer and supplier agent endpoints (verified by a person), and the log.
 * Anything sent outward still goes through Approvals and the outbox.
 */
export type * from "./types";
export * from "./logic";
export { externalSystemsApi, httpExternalSystems, mockExternalSystems, type ExternalSystemsApi, type PartnerCandidate, PARTNER_ROLES } from "./api";
export * from "./hooks";
export { resetExternalSystemsMock } from "./mock";
