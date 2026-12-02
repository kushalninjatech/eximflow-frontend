/** Security (SET-15): policy checks. */
import type { SecurityPolicy, SessionInfo, SignInMethod } from "./api";

export const SIGN_IN_LABELS: Record<SignInMethod, string> = { password: "Email and password", email_code: "Email code", google: "Google", microsoft: "Microsoft", saml_sso: "Single sign-on (SAML)" };
export const SESSION_TIMEOUTS = [8, 12, 24, 72, 168, 720] as const;

export const REGION_LABELS: Record<string, string> = { "in-west-1": "India (Mumbai)", "ap-south-1": "India (Mumbai)", "eu-central-1": "European Union (Frankfurt)", "me-central-1": "UAE (Dubai)", "us-east-1": "United States (Virginia)", "sa-east-1": "Brazil (São Paulo)" };

export function regionLabel(cell: string): string {
  return REGION_LABELS[cell] ?? cell;
}

export function policyErrors(p: Pick<SecurityPolicy, "allowed_sign_in" | "session_timeout_hours">): Record<string, string> {
  const e: Record<string, string> = {};
  if (!p.allowed_sign_in.length) e.allowed_sign_in = "Keep at least one way to sign in.";
  if (!(SESSION_TIMEOUTS as readonly number[]).includes(p.session_timeout_hours)) e.session_timeout_hours = "Choose one of the listed session lengths.";
  return e;
}

/** What requiring two-step sign-in would do right now ("3 people will be asked to set it up"). */
export function twoFactorImpact(p: Pick<SecurityPolicy, "require_two_factor" | "members_without_two_factor">, next: boolean): string | null {
  if (!next || p.require_two_factor || !p.members_without_two_factor) return null;
  return `${p.members_without_two_factor} ${p.members_without_two_factor === 1 ? "person" : "people"} will be asked to set up two-step sign-in next time they sign in.`;
}

export function otherSessions(s: readonly SessionInfo[]): SessionInfo[] {
  return s.filter((x) => !x.current);
}
