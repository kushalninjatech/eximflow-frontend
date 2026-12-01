import { api, type Schema } from "@/lib/api/core/typed";
import type { RulePacksApi } from "./api";

export const rulePacksHttp: RulePacksApi = {
  list: (query) => api.get("/rule-packs", { query }),
  get: (id) => api.get("/rule-packs/{rule_pack_id}", { path: { rule_pack_id: id } }),
  create: (body, opts) => api.post("/rule-packs", { body: body as Schema<"RulePackCreate">, idempotencyKey: opts?.idempotencyKey }),
  update: (id, body, ifMatch) => api.put("/rule-packs/{rule_pack_id}", { path: { rule_pack_id: id }, body: body as Schema<"RulePackUpdate">, ifMatch }),
  publish: (id, notes, ifMatch) => api.post("/rule-packs/{rule_pack_id}/publish", { path: { rule_pack_id: id }, body: { notes }, ifMatch }),
  archive: async (id, ifMatch) => {
    await api.delete("/rule-packs/{rule_pack_id}", { path: { rule_pack_id: id }, ifMatch });
  },
  restore: (id) => api.post("/rule-packs/{rule_pack_id}/restore", { path: { rule_pack_id: id } }),
  versions: (id) => api.get("/rule-packs/{rule_pack_id}/versions", { path: { rule_pack_id: id } }),
  version: (id, n) => api.get("/rule-packs/{rule_pack_id}/versions/{version_no}", { path: { rule_pack_id: id, version_no: n } }),
  installStarter: () => api.post("/rule-packs/install-starter"),
  preview: (facts) => api.post("/required-documents/preview", { body: { facts: facts as Schema<"ShipmentFacts"> } }),
  suggestions: (query) => api.get("/rule-suggestions", { query }),
  suggestion: (id) => api.get("/rule-suggestions/{rule_suggestion_id}", { path: { rule_suggestion_id: id } }),
  createSuggestion: (body) => api.post("/rule-suggestions", { body: body as Schema<"RuleSuggestionCreate"> }),
  acceptSuggestion: (id, body) => api.post("/rule-suggestions/{rule_suggestion_id}/accept", { path: { rule_suggestion_id: id }, body }),
  rejectSuggestion: (id, reason) => api.post("/rule-suggestions/{rule_suggestion_id}/reject", { path: { rule_suggestion_id: id }, body: { reason } }),
  checkRules: () => api.get("/check-rules"),
  updateCheckRule: (id, body, ifMatch) => api.patch("/check-rules/{check_rule_id}", { path: { check_rule_id: id }, body, ifMatch }),
  installStarterCheckRules: () => api.post("/check-rules/install-starter"),
};
