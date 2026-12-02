import { describe, expect, it } from "vitest";
import {
  canTransition,
  QUOTATION_TRANSITIONS,
  REQUIREMENT_TRANSITIONS,
  SALES_ORDER_TRANSITIONS,
  statusLabel,
  statusTone,
  transitionRefusal,
} from "../states";

describe("status machines", () => {
  it("match the backend tables", () => {
    expect(canTransition(QUOTATION_TRANSITIONS, "draft", "sent")).toBe(true);
    expect(canTransition(QUOTATION_TRANSITIONS, "draft", "accepted")).toBe(false);
    expect(canTransition(QUOTATION_TRANSITIONS, "accepted", "superseded")).toBe(false);
    expect(canTransition(REQUIREMENT_TRANSITIONS, "lost", "new")).toBe(true);
    expect(canTransition(REQUIREMENT_TRANSITIONS, "won", "lost")).toBe(false);
    expect(canTransition(SALES_ORDER_TRANSITIONS, "partially_shipped", "cancelled")).toBe(false);
    expect(canTransition(SALES_ORDER_TRANSITIONS, "pi_issued", "confirmed")).toBe(true);
  });

  it("explain refusals in the backend's words", () => {
    expect(transitionRefusal("quotation", QUOTATION_TRANSITIONS, "draft", "accepted")?.message).toBe("A quotation can't move from Draft to Accepted.");
    expect(transitionRefusal("requirement", REQUIREMENT_TRANSITIONS, "new", "lost")?.code).toBe("reason_required");
    expect(transitionRefusal("requirement", REQUIREMENT_TRANSITIONS, "new", "lost", "Price too high")).toBeNull();
  });

  it("label and tone every status", () => {
    expect(statusLabel("pi_issued")).toBe("PI issued");
    expect(statusLabel("something_new")).toBe("Something new");
    expect(statusTone("lost")).toBe("block");
    expect(statusTone("unknown")).toBe("neutral");
  });
});
