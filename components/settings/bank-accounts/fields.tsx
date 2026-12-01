"use client";

// Bank account form (SET-04, ONB-02): fields follow the bank's country (IBAN first, the local routing code, AD code in India).
import { ROUTING_TYPES, usesIban, validateBankAccountForm, type BankAccount, type BankAccountCreate, type BankAccountKind } from "@/lib/api/bank-accounts";
import type { FieldSpec, FormValues } from "@/components/patterns";
import { CountryPicker, CurrencyPicker } from "@/components/ui";
import { str, throwIfErrors, useSettingsT } from "../kit";

const KINDS: BankAccountKind[] = ["current", "savings", "foreign_currency", "eefc", "other"];

export function useBankFields(): FieldSpec[] {
  const { t, tx } = useSettingsT();
  const country = (v: FormValues) => String(v.country ?? "");
  return [
    { name: "label", label: t("bank.fields.label"), type: "text", required: true, placeholder: t("bank.placeholders.label"), help: t("bank.help.label"), span: 2 },
    {
      name: "country",
      label: t("bank.fields.country"),
      type: "custom",
      required: true,
      render: (p) => <CountryPicker id={p.id} label={t("bank.fields.country")} labelHidden value={p.value} onChange={(v) => p.onChange(v)} invalid={p.invalid} disabled={p.disabled} />,
    },
    {
      name: "currency",
      label: t("bank.fields.currency"),
      type: "custom",
      required: true,
      render: (p) => <CurrencyPicker id={p.id} label={t("bank.fields.currency")} labelHidden value={p.value} onChange={(v) => p.onChange(v)} invalid={p.invalid} disabled={p.disabled} />,
    },
    { name: "bank_name", label: t("bank.fields.bankName"), type: "text", required: true, placeholder: t("bank.placeholders.bankName") },
    { name: "account_holder", label: t("bank.fields.holder"), type: "text", required: true, help: t("bank.help.holder") },
    { name: "iban", label: t("bank.fields.iban"), type: "text", required: false, hidden: (v) => !usesIban(country(v)), help: t("bank.help.iban") },
    { name: "account_number", label: t("bank.fields.accountNumber"), type: "text", hidden: (v) => usesIban(country(v)) },
    { name: "swift_bic", label: t("bank.fields.swift"), type: "text", help: t("bank.help.swift") },
    {
      name: "routing_code",
      label: t("bank.fields.routing"),
      type: "text",
      hidden: (v) => !ROUTING_TYPES[country(v)],
      help: t("bank.help.routing"),
    },
    { name: "ad_code", label: t("bank.fields.adCode"), type: "text", hidden: (v) => country(v) !== "IN", help: t("bank.help.adCode") },
    { name: "kind", label: t("bank.fields.kind"), type: "select", options: KINDS.map((k) => ({ value: k, label: tx(`bank.kinds.${k}`) })) },
    { name: "bank_address", label: t("bank.fields.bankAddress"), type: "textarea", span: 2, section: t("bank.sections.more") },
    { name: "intermediary_bank", label: t("bank.fields.intermediaryBank"), type: "text", section: t("bank.sections.more") },
    { name: "intermediary_swift", label: t("bank.fields.intermediarySwift"), type: "text", section: t("bank.sections.more") },
    { name: "is_default", label: t("bank.fields.isDefault"), type: "checkbox", span: 2, help: t("bank.help.isDefault") },
  ];
}

export function bankInitial(a: BankAccount | null, defaults: { country: string; currency: string }): FormValues {
  if (!a) return { country: defaults.country, currency: defaults.currency, kind: "current", is_default: false };
  return {
    label: a.label,
    country: a.country,
    currency: a.currency,
    bank_name: a.bank_name,
    account_holder: a.account_holder,
    iban: a.masked ? "" : (a.iban ?? ""),
    account_number: a.masked ? "" : (a.account_number ?? ""),
    swift_bic: a.swift_bic ?? "",
    routing_code: a.routing_code ?? "",
    ad_code: a.ad_code ?? "",
    kind: a.kind,
    bank_address: a.bank_address ?? "",
    intermediary_bank: a.intermediary_bank ?? "",
    intermediary_swift: a.intermediary_swift ?? "",
    is_default: a.is_default,
  };
}

/** Form values → create body, checked with the backend's rules (IBAN mod-97, BIC country, IFSC, ABA). */
export function bankBody(v: FormValues): BankAccountCreate {
  const country = str(v.country);
  const iban = usesIban(country) ? str(v.iban) || null : null;
  const body: BankAccountCreate = {
    label: str(v.label),
    country,
    currency: str(v.currency),
    bank_name: str(v.bank_name),
    account_holder: str(v.account_holder),
    iban,
    account_number: iban ? null : str(v.account_number) || null,
    swift_bic: str(v.swift_bic) || null,
    routing_type: ROUTING_TYPES[country]?.type ?? null,
    routing_code: ROUTING_TYPES[country] ? str(v.routing_code) || null : null,
    ad_code: country === "IN" ? str(v.ad_code) || null : null,
    kind: ((str(v.kind) || "current") as BankAccountKind),
    bank_address: str(v.bank_address) || null,
    intermediary_bank: str(v.intermediary_bank) || null,
    intermediary_swift: str(v.intermediary_swift) || null,
    is_default: v.is_default === true,
  };
  throwIfErrors(validateBankAccountForm(body));
  return body;
}
