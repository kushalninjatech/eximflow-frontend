/**
 * Live-update rules for the setup domains (settings, onboarding, data in/out). The stream registry's defaults
 * refetch a subject's domain when the subject type is known; these rules cover events whose type doesn't
 * map to our query domains (`registration.*` → "registrations", `workspace.*` → data requests, …).
 */
import { registerStreamAttention, registerStreamInvalidation } from "@/lib/api/stream";

/** Event type prefix → the query-key prefixes to refetch (keys start with the API path's first segment). */
export const SETUP_STREAM_RULES: Record<string, string[][]> = {
  "registration.": [["registrations"]],
  "invitation.": [["workspace", "list_invitations"]],
  "membership.": [["workspace", "list_members"], ["roles"]],
  "fx_rate.": [["fx-rates"]],
  "message_template.": [["message-templates"]],
  "document_template.": [["document-templates"]],
  "import.": [["imports"]],
  "export.": [["exports"]],
  "integration.": [["integrations"], ["onboarding"]],
  "tally.": [["integrations", "tally"]],
  "rule_suggestion.": [["rule-suggestions"]],
  "rule_pack.": [["rule-packs"]],
  "workspace.export_": [["workspace", "list_data_requests"]],
  "workspace.delete_": [["workspace", "get_workspace_deletion_request"], ["workspace", "list_data_requests"]],
  "workspace.country_packs_changed": [["country-packs"], ["registration-types"]],
};

let registered: (() => void)[] | null = null;

/** Register once (idempotent). Called by the setup domains' hooks modules; returns an unregister for tests. */
export function registerSetupStreamRules(): () => void {
  if (!registered) {
    registered = [
      ...Object.entries(SETUP_STREAM_RULES).map(([prefix, keys]) => registerStreamInvalidation(prefix, () => keys)),
      registerStreamAttention("workspace.export_ready", () => ({ text: "Your workspace export is ready to download", tone: "ok", href: "/settings/data" })),
      registerStreamAttention("export.completed", () => ({ text: "Your export is ready", tone: "ok", href: "/settings/data" })),
      registerStreamAttention("export.failed", () => ({ text: "An export failed", tone: "block", href: "/settings/data" })),
      registerStreamAttention("import.completed", () => ({ text: "Import finished", tone: "ok", href: "/settings/data" })),
      registerStreamAttention("registration.expired", (e) => ({ text: `${String(e.payload.name ?? "A registration")} has expired`, tone: "block", href: "/settings/registrations" })),
      registerStreamAttention("rule_suggestion.proposed", () => ({ text: "New rule suggested by AI", tone: "info", href: "/rule-packs" })),
    ];
  }
  return () => {
    registered?.forEach((fn) => fn());
    registered = null;
  };
}
