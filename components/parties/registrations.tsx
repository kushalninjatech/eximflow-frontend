"use client";

// Registrations (tax and trade ids) for a party, rendered from the party's country pack (plan §7, PackForm):
// the pack's id types and names, its hints as help, and the backend's own check digits as typed. A new country
// needs pack data, not code; countries without a deep pack take any id as written ("Other registration").
import { useMemo } from "react";
import { useCountryPack } from "@/lib/api/me";
import { packCodeFor } from "@/lib/packs";
import { RefChip } from "@/components/ui";
import { packFields, usePatternsT, NotStated, type FieldSpec, type FormValues, type PackFieldSchema } from "@/components/patterns";
import { normalizeTaxId, taxIdTypesFor, tradeDocumentIds, validateTaxId, type TaxIdIssueCode } from "@/lib/api/parties/logic";
import type { TaxId } from "@/lib/api/parties";
import { usePartiesT, type PartiesT } from "./shared";

/** "CORPORATE_NUMBER" → "Corporate number"; short codes (VAT, GSTIN) stay as they are. */
export function shortType(code: string): string {
  if (code.length <= 6 && !code.includes("_")) return code;
  const s = code.replace(/_/g, " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const OTHER_FIELD = "tax:OTHER";
export const taxField = (code: string) => `tax:${code}`;

export function taxIssueText(t: PartiesT, code: TaxIdIssueCode, params: Record<string, string> = {}): string {
  return t(`taxIds.issues.${code}`, { name: params.name ?? params.type ?? "", hint: params.hint ?? "", prefix: params.prefix ?? "", type: params.type ?? "", allowed: params.allowed ?? "" });
}

/** The id types a party in `country` can carry, named by the loaded pack when it knows the code. */
export function usePartyIdTypes(country: string | null | undefined) {
  const pack = useCountryPack(country ? packCodeFor(country) : null);
  return useMemo(() => {
    const names = new Map((pack.data?.tax_ids ?? []).map((x) => [x.code, x.name]));
    return taxIdTypesFor(country).map((x) => ({ ...x, name: names.get(x.code) ?? x.name }));
  }, [country, pack.data]);
}

/**
 * Form fields for the registrations section: one per pack id type plus "Other registration", built with the
 * shared PackForm renderer (`packFields`) and checked with the backend's rules as the person types.
 */
export function useRegistrationFields(country: string | null | undefined, section: string): FieldSpec[] {
  const t = usePartiesT();
  const tp = usePatternsT();
  const types = usePartyIdTypes(country);
  return useMemo(() => {
    const c = (country ?? "").toUpperCase();
    const schema: PackFieldSchema[] = types.map((x) => ({ key: taxField(x.code), label: `${x.name} (${x.code})`, hint: x.hint, kind: "text", required: false, multiple: false, onTradeDocuments: x.onTradeDocuments, expires: false }));
    const fields: FieldSpec[] = packFields(schema, tp).map((f, i) => {
      const type = types[i];
      return {
        ...f,
        label: type.code === type.name ? type.code : f.label,
        section,
        placeholder: type.hint,
        validate: (value: string) => {
          if (!value.trim() || !c) return null;
          const r = validateTaxId(c, { type: type.code, value });
          return r.ok ? null : taxIssueText(t, r.code ?? "tax_id_format", { name: type.code, hint: type.hint, ...(r.params ?? {}) });
        },
      } satisfies FieldSpec;
    });
    fields.push({
      name: OTHER_FIELD,
      label: t("taxIds.untyped"),
      type: "text",
      section,
      span: 2,
      autoComplete: "off",
      help: types.length ? t("taxIds.otherHelp") : t("taxIds.anyHelp"),
    });
    return fields;
  }, [types, country, section, t, tp]);
}

/** Form values → the `tax_ids` list (normalised, empty fields dropped). */
export function taxIdsFromValues(values: FormValues): TaxId[] {
  const out: TaxId[] = [];
  for (const [k, v] of Object.entries(values)) {
    if (!k.startsWith("tax:") || typeof v !== "string" || !v.trim()) continue;
    out.push({ type: k.slice(4), value: normalizeTaxId(v) || v.trim() });
  }
  return out;
}

/** The party's list → form values (an id the country doesn't type goes to "Other registration"). */
export function valuesFromTaxIds(country: string, taxIds: readonly TaxId[]): FormValues {
  const known = new Set(taxIdTypesFor(country).map((x) => x.code));
  const out: FormValues = {};
  for (const x of taxIds) {
    const key = known.has(x.type) ? taxField(x.type) : OTHER_FIELD;
    if (!out[key]) out[key] = x.value;
  }
  return out;
}

/** Warnings (unofficial check digits): saved, but worth a second look. */
export function registrationWarnings(t: PartiesT, country: string, values: FormValues): string[] {
  const out: string[] = [];
  for (const x of taxIdsFromValues(values)) {
    if (x.type === "OTHER") continue;
    const r = validateTaxId(country, x);
    if (r.ok && r.warning) out.push(t("taxIds.warningChecksum", { name: x.type }));
  }
  return out;
}

/** Read-only list of a party's registrations, trade-document ids first (copy on click). */
export function RegistrationsList({ country, taxIds }: { country: string; taxIds: readonly TaxId[] }) {
  const t = usePartiesT();
  const types = usePartyIdTypes(country);
  const ordered = useMemo(() => {
    const onDocs = tradeDocumentIds(country, taxIds);
    const rest = taxIds.filter((x) => !onDocs.some((d) => d.type === x.type && d.value === x.value));
    return [...onDocs.map((d) => ({ type: d.type, value: d.value, onDocs: true })), ...rest.map((r) => ({ ...r, onDocs: false }))];
  }, [country, taxIds]);
  if (!taxIds.length) return <NotStated />;
  return (
    <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
      {ordered.map((x) => {
        const name = types.find((y) => y.code === x.type)?.name;
        return (
          <li key={`${x.type}:${x.value}`} className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="min-w-14 shrink-0 text-[12px] font-medium text-ink-3" title={name}>
              {x.type === "OTHER" || x.type === "TAX" ? t("taxIds.otherShort") : shortType(x.type)}
            </span>
            <RefChip value={x.value} size="sm" label={name ? `${name} ${x.value}` : x.value} />
            {x.onDocs && <span className="text-[11.5px] text-ink-4">{t("taxIds.onDocuments")}</span>}
          </li>
        );
      })}
    </ul>
  );
}
