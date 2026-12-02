import { describe, expect, it } from "vitest";
import {
  accountIdentifier,
  bankAccountState,
  bic11,
  changesBankDetails,
  coolingEndsAt,
  formatIban,
  ibanCheckDigits,
  ibanLength,
  isPayable,
  last4,
  maskTail,
  normalizeBankValues,
  recentlyChanged,
  shouldBecomeDefault,
  usesIban,
  validateAccountNumber,
  validateBic,
  validateIban,
  validateIfsc,
  verifyNoteIssue,
  verifyRefusal,
} from "../logic/banking";
import { iban } from "../mock/ids";

const HOUR = 3_600_000;

describe("IBAN", () => {
  it("accepts the ISO 13616 example and normalises spacing and the IBAN prefix", () => {
    expect(validateIban("IBAN GB82 WEST 1234 5698 7654 32")).toEqual({ ok: true, value: "GB82WEST12345698765432" });
    expect(validateIban("de89 3704 0044 0532 0130 00").ok).toBe(true);
  });

  it("explains the first thing wrong: shape, country, length, BBAN, checksum", () => {
    expect(validateIban("1234")).toMatchObject({ code: "iban_format" });
    expect(validateIban("US12345678901234")).toMatchObject({ code: "iban_country", params: { country: "US" } });
    expect(validateIban("DE8937040044053201300")).toMatchObject({ code: "iban_length", params: { expected: 22, actual: 21 } });
    expect(validateIban("NL91ABNA04171643A0")).toMatchObject({ code: "iban_bban_format" });
    expect(validateIban("GB83WEST12345698765432")).toMatchObject({ code: "iban_checksum" });
  });

  it("builds check digits that validate, for many registry countries", () => {
    expect(ibanCheckDigits("GB", "WEST12345698765432")).toBe("82");
    for (const [cc, bban] of [["DE", "370400440532013000"], ["AE", "0331234567890123456"], ["BR", "00360305000010009795493P1"], ["TR", "0006100519786457841326"], ["SA", "80000000608010167519"]]) {
      expect(validateIban(iban(cc, bban)).ok, cc).toBe(true);
    }
  });

  it("knows which countries use IBANs and their lengths", () => {
    expect(usesIban("de")).toBe(true);
    expect(usesIban("US")).toBe(false);
    expect(ibanLength("DE")).toBe(22);
    expect(ibanLength("BR")).toBe(29);
    expect(formatIban("GB82WEST12345698765432")).toBe("GB82 WEST 1234 5698 7654 32");
  });
});

describe("SWIFT/BIC, account numbers, IFSC", () => {
  it("validates shape and the expected country; flags test BICs", () => {
    expect(validateBic("deut de ff")).toEqual({ ok: true, value: "DEUTDEFF" });
    expect(validateBic("DEUTDEFF500", "DE").ok).toBe(true);
    expect(validateBic("DEUTDEFF", "FR")).toMatchObject({ ok: false, code: "bic_country_mismatch", params: { actual: "DE", expected: "FR" } });
    expect(validateBic("DEUT1EFF")).toMatchObject({ code: "bic_format" });
    expect(validateBic("DEUTDEF0")).toMatchObject({ ok: true, warning: "bic_test" });
    expect(bic11("DEUTDEFF")).toBe("DEUTDEFFXXX");
  });

  it("account numbers are 4–34 letters/digits; IFSC has a fixed shape", () => {
    expect(validateAccountNumber("0012-3456 78")).toEqual({ ok: true, value: "0012345678" });
    expect(validateAccountNumber("12")).toMatchObject({ ok: false, code: "account_number_invalid" });
    expect(validateIfsc("sbin0001234").ok).toBe(true);
    expect(validateIfsc("SBIN1001234").ok).toBe(false);
  });

  it("normalizeBankValues checks the account's own BIC against the IBAN country, not the intermediary's", () => {
    const de = iban("DE", "370400440532013000");
    const ok = normalizeBankValues({ iban: de.toLowerCase(), swift_bic: "hhbkdehh", intermediary_swift: "PCBKUS33" }, "DE");
    expect(ok.issues).toEqual([]);
    expect(ok.values).toMatchObject({ iban: de, swift_bic: "HHBKDEHH", intermediary_swift: "PCBKUS33" });
    const wrong = normalizeBankValues({ iban: de, swift_bic: "HHBKFRPP" }, "DE");
    expect(wrong.issues).toEqual([{ field: "swift_bic", code: "bic_country_mismatch", params: { actual: "FR", expected: "DE" } }]);
    const ifsc = normalizeBankValues({ account_number: "50200012345678", routing_type: "IFSC", routing_code: "bad" }, "IN");
    expect(ifsc.issues).toEqual([{ field: "routing_code", code: "ifsc_invalid" }]);
  });
});

describe("masking", () => {
  it("matches the backend: 4 dots + last 4, short values fully masked", () => {
    expect(maskTail("DE89 3704 0044 0532 0130 00")).toBe("••••3000");
    expect(maskTail("123456")).toBe("••••••");
    expect(maskTail(null)).toBeNull();
    expect(last4("50200012345678")).toBe("5678");
    expect(last4("123456")).toBeNull();
  });

  it("shows the IBAN grouped when revealed, masked as sent otherwise", () => {
    expect(accountIdentifier({ iban: "GB82WEST12345698765432", account_number: null, account_last4: "5432", masked: false })).toBe("GB82 WEST 1234 5698 7654 32");
    expect(accountIdentifier({ iban: "••••5432", account_number: null, account_last4: "5432", masked: true })).toBe("••••5432");
    expect(accountIdentifier({ iban: null, account_number: null, account_last4: "5432", masked: true })).toBe("•••• 5432");
  });
});

describe("change-of-bank-details safeguards", () => {
  const now = Date.parse("2026-12-02T12:00:00Z");
  const changed = (hours: number) => new Date(now - hours * HOUR).toISOString();

  it("anything but is_default resets verification", () => {
    const before = { label: "EUR", iban: "DE1", is_default: false };
    expect(changesBankDetails(before, { is_default: true })).toBe(false);
    expect(changesBankDetails(before, { label: "EUR" })).toBe(false);
    expect(changesBankDetails(before, { iban: "DE2" })).toBe(true);
    expect(changesBankDetails(before, { label: "EUR payments" })).toBe(true);
  });

  it("cooling period: 72 hours after a change, even once verified", () => {
    expect(recentlyChanged(changed(71), now)).toBe(true);
    expect(recentlyChanged(changed(73), now)).toBe(false);
    expect(coolingEndsAt("2026-12-01T00:00:00.000Z")).toBe("2026-12-04T00:00:00.000Z");
    expect(isPayable({ archived_at: null, verification_status: "verified", details_changed_at: changed(100) }, now)).toBe(true);
    expect(isPayable({ archived_at: null, verification_status: "verified", details_changed_at: changed(10) }, now)).toBe(false);
    expect(isPayable({ archived_at: null, verification_status: "unverified", details_changed_at: changed(100) }, now)).toBe(false);
    expect(isPayable({ archived_at: changed(1), verification_status: "verified", details_changed_at: changed(100) }, now)).toBe(false);
  });

  it("one badge state per account", () => {
    const base = { archived_at: null, verification_status: "verified" as const, details_changed_at: changed(100) };
    expect(bankAccountState(base, now)).toBe("payable");
    expect(bankAccountState({ ...base, details_changed_at: changed(5) }, now)).toBe("cooling");
    expect(bankAccountState({ ...base, verification_status: "unverified" }, now)).toBe("unverified");
    expect(bankAccountState({ ...base, archived_at: changed(1) }, now)).toBe("archived");
  });

  it("verification needs bank:verify and a second person, checked in the backend's order", () => {
    const account = { archived_at: null, verification_status: "unverified" as const, details_changed_by: "u-editor", created_by: "u-creator" };
    const verifier = { id: "u-finance", permissions: ["bank:verify"] };
    expect(verifyRefusal(account, verifier)).toBeNull();
    expect(verifyRefusal(account, { id: "u-x", permissions: [] })).toBe("no_permission");
    expect(verifyRefusal({ ...account, archived_at: "2026-01-01" }, verifier)).toBe("archived");
    expect(verifyRefusal({ ...account, verification_status: "verified" }, verifier)).toBe("already_verified");
    expect(verifyRefusal(account, { id: "u-editor", permissions: ["bank:verify"] })).toBe("second_person_required");
    expect(verifyRefusal(account, { id: "u-creator", permissions: ["bank:verify"] })).toBe("second_person_required");
  });

  it("the verifier's note is 3–500 characters", () => {
    expect(verifyNoteIssue("ok")).toBe("too_short");
    expect(verifyNoteIssue("Called on +49 40 123")).toBeNull();
    expect(verifyNoteIssue("x".repeat(501))).toBe("too_long");
  });

  it("the first live account of a currency becomes its default", () => {
    expect(shouldBecomeDefault([], "EUR", false)).toBe(true);
    expect(shouldBecomeDefault([{ currency: "EUR", archived_at: null }], "EUR", false)).toBe(false);
    expect(shouldBecomeDefault([{ currency: "EUR", archived_at: "x" }], "EUR", false)).toBe(true);
    expect(shouldBecomeDefault([{ currency: "USD", archived_at: null }], "EUR", false)).toBe(true);
  });
});
