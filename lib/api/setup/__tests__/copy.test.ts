import { afterEach, describe, expect, it } from "vitest";
import { enMessages, mergeMessages, setActiveMessages } from "@/lib/i18n/messages";
import { resetLocaleContext, setLocaleContext } from "@/lib/locale-context";
import { tSetup } from "@/lib/api/setup/copy";
import { templateError } from "@/lib/api/numbering/logic";
import { checkRegistrationNumber } from "@/lib/api/registrations/logic";

afterEach(() => {
  setActiveMessages(enMessages);
  resetLocaleContext();
});

describe("logic-layer copy", () => {
  it("reads the settings catalogue, with values and escaped braces", () => {
    expect(tSetup("logic.common.country")).toBe("Choose the country.");
    expect(tSetup("logic.users.already_member", { email: "lena@example.de" })).toBe("lena@example.de is already a member of this workspace.");
    expect(templateError("EXP-{seq:4}{seq:2}")).toBe("The template needs exactly one {seq:N} placeholder.");
    expect(templateError("EXP-{seq:4}{%")).toBe("Braces are only allowed around placeholders.");
  });
  it("follows the active catalogue and locale", () => {
    const de = mergeMessages(enMessages, { settings: { logic: { common: { country: "Wählen Sie das Land." } } } } as never);
    setActiveMessages(de);
    setLocaleContext({ uiLocale: "de" });
    expect(tSetup("logic.common.country")).toBe("Wählen Sie das Land.");
    // keys the catalogue lacks fall back to English
    expect(tSetup("logic.common.city")).toBe("Enter the city.");
    const r = checkRegistrationNumber("IN", "IEC", "");
    expect(r.ok).toBe(false);
  });
});
