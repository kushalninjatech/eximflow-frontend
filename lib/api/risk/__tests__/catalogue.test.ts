import { describe, expect, it } from "vitest";
import risk from "@/messages/en/risk.json";
import portals from "@/messages/en/portals.json";
import { DECIDE_ISSUE_TEXT, LIST_CODES } from "../logic/screening";
import { DECLARATION_ISSUE_TEXT, DECLARATION_REFUSAL_TEXT, POLICY_ISSUE_TEXT } from "../logic/insurance";
import { APPROVAL_REFUSAL_TEXT, CLAIM_ISSUE_TEXT, CLAIM_KINDS, CLAIM_STATUSES, METHODS_BY_DIRECTION, RECOVERY_ISSUE_TEXT, SETTLEMENT_ISSUE_TEXT, TRANSITION_ISSUE_TEXT } from "@/lib/api/claims/logic";
import { SHARE_ISSUE_TEXT } from "@/lib/api/share-links/logic";
import { CAPABILITIES, EXTERNAL_USER_ISSUE_TEXT, MILESTONE_ISSUE_TEXT, PO_ISSUE_TEXT, UPLOAD_ISSUE_TEXT } from "@/lib/api/portals/logic";

/** The mock's English detail and the catalogue must say the same thing (the UI shows the catalogue). */
function same(map: Record<string, string>, cat: Record<string, string>) {
  expect(Object.keys(cat).sort()).toEqual(Object.keys(map).sort());
  for (const [k, v] of Object.entries(map)) expect(cat[k], k).toBe(v);
}

describe("risk and portals catalogues", () => {
  it("every issue code has the same English text in the catalogue", () => {
    same(DECIDE_ISSUE_TEXT, risk.screening.issues);
    same(POLICY_ISSUE_TEXT, risk.insurance.issues.policy);
    same(DECLARATION_ISSUE_TEXT, risk.insurance.issues.declaration);
    same(DECLARATION_REFUSAL_TEXT, risk.insurance.issues.transition);
    same(TRANSITION_ISSUE_TEXT, risk.claims.issues.transition);
    same(SETTLEMENT_ISSUE_TEXT, risk.claims.issues.settlement);
    same(APPROVAL_REFUSAL_TEXT, risk.claims.issues.approval);
    same(RECOVERY_ISSUE_TEXT, risk.claims.issues.recovery);
    same(CLAIM_ISSUE_TEXT, risk.claims.issues.create);
    same(SHARE_ISSUE_TEXT, portals.share.issues);
    same(EXTERNAL_USER_ISSUE_TEXT, portals.portal.issues.account);
    same(UPLOAD_ISSUE_TEXT, portals.portal.issues.upload);
    same(MILESTONE_ISSUE_TEXT, portals.portal.issues.milestone);
    same(PO_ISSUE_TEXT, portals.portal.issues.po);
  });

  it("every enum value has a label", () => {
    for (const c of LIST_CODES) expect(risk.screening.lists[c]).toBeTruthy();
    for (const s of CLAIM_STATUSES) expect(risk.claims.status[s]).toBeTruthy();
    for (const k of CLAIM_KINDS) expect(risk.claims.kind[k]).toBeTruthy();
    for (const m of [...METHODS_BY_DIRECTION.received, ...METHODS_BY_DIRECTION.filed]) expect(risk.claims.method[m]).toBeTruthy();
    for (const caps of Object.values(CAPABILITIES)) for (const k of caps.upload_kinds) expect(portals.portal.uploadKind[k]).toBeTruthy();
  });

  it("never says the word the UI doesn't use", () => {
    expect(JSON.stringify(risk) + JSON.stringify(portals)).not.toMatch(/\bagents?\b/i);
  });
});
