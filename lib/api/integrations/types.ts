export type IntegrationStatus = "connected" | "not_connected" | "planned" | "needs_attention";

export type IntegrationCategory = "messaging" | "logistics" | "data" | "finance";

export interface Integration {
  provider: string;
  name: string;
  /** Neutral initials glyph; we never render other companies' logos. */
  initials: string;
  /** How the connection is made, e.g. "Composio · OAuth per user". */
  via: string;
  category: IntegrationCategory;
  status: IntegrationStatus;
  description: string;
  /** Automations that use this connection. */
  used_by: string[];
  /** Short health line for the card footer, e.g. "3 inboxes", "38 boxes tracked". */
  summary: string | null;
  /** Account or company it is connected to. */
  account: string | null;
  last_sync: string | null;
  /** Last error, when status is needs_attention. */
  error: { message: string; at: string } | null;
  /** What the connection is allowed to do. */
  scopes: string[];
  /** Shown as the featured local connector at the top (Tally). */
  featured?: boolean;
  /** Built into EximFlow (e.g. Excel import); cannot be disconnected. */
  built_in?: boolean;
  /** For planned integrations: this tenant asked to be told when it ships. */
  waitlisted?: boolean;
}

export interface IntegrationsList {
  items: Integration[];
}

/** `POST /integrations/{provider}/connect` → OAuth redirect in http mode; mock connects directly. */
export interface ConnectResult {
  redirect_url: string | null;
  integration: Integration | null;
}
