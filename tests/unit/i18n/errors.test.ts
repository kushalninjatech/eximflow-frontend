import { describe, expect, it } from "vitest";
import { ApiError, ERROR_KINDS, apiErrorFrom } from "@/lib/api/core/errors";
import { enMessages } from "@/lib/i18n/messages";
import { errorText } from "@/lib/i18n/errors";
import { makeTranslator } from "@/lib/i18n/translator";

describe("error copy", () => {
  const t = makeTranslator("common");
  it("has a catalogue line for every error kind", () => {
    for (const kind of ERROR_KINDS) expect(enMessages.common.errors).toHaveProperty(kind);
  });
  it("uses the catalogue for generic errors and the server's words when they are for people", () => {
    expect(errorText(t, new ApiError({ title: "x", status: 503 }))).toBe("A connected service isn't responding. Try again in a minute.");
    expect(errorText(t, new ApiError({ title: "x", status: 500, detail: "Traceback…" }))).toBe("EximFlow hit a problem on its side. Try again in a minute.");
    expect(errorText(t, new ApiError({ title: "x", status: 409, detail: "Close EXP-0418 first.", details: { code: "has_dependents" } }))).toBe("Close EXP-0418 first.");
    expect(errorText(t, apiErrorFrom({ title: "x", status: 412, details: { current_version: 4 } }))).toMatch(/Someone else changed this/);
    expect(errorText(t, new Error("boom"))).toBe("Something went wrong. Try again.");
  });
});
