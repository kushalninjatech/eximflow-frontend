/**
 * Security (SET-15). API_PLAN §2 says "no API: Clerk's own components" for two-factor and sessions; the
 * workspace-wide policy (require two-step, allowed sign-in methods, session length) has no endpoint yet.
 * These shapes are ours; the http adapter calls the paths we'd expect and is marked `// MOCK:`.
 */
export type SignInMethod = "password" | "email_code" | "google" | "microsoft" | "saml_sso";

export interface SecurityPolicy {
  require_two_factor: boolean;
  allowed_sign_in: SignInMethod[];
  session_timeout_hours: number;
  /** Where the workspace's data lives (`TenantRead.home_cell`), read-only. */
  data_region: string;
  /** Members without two-step sign-in, so the owner sees who a "require" would lock out. */
  members_without_two_factor: number;
  version: number;
}

export interface SessionInfo {
  id: string;
  device: string;
  browser: string;
  location: string;
  ip_masked: string;
  last_active_at: string;
  current: boolean;
}

export interface SecurityApi {
  policy(): Promise<SecurityPolicy>;
  savePolicy(body: Pick<SecurityPolicy, "require_two_factor" | "allowed_sign_in" | "session_timeout_hours">, ifMatch: string): Promise<SecurityPolicy>;
  /** My signed-in devices (Clerk sessions). */
  sessions(): Promise<SessionInfo[]>;
  revokeSession(id: string): Promise<void>;
}
