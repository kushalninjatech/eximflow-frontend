"use client";

import type { CountryPack, Tenant } from "@/lib/api/settings";
import { companySchema, fieldErrors } from "@/lib/api/settings/validation";
import { Field, Select, TextInput } from "./form";

export interface CompanyValues {
  legal_name: string;
  trading_name: string;
  country: string;
  tax_ids: Record<string, string>;
  address: string;
  main_ports: string;
}

export function companyValuesFrom(t: Tenant): CompanyValues {
  return {
    legal_name: t.legal_name,
    trading_name: t.trading_name,
    country: t.country,
    tax_ids: { ...t.tax_ids },
    address: t.address,
    main_ports: t.main_ports.join(", "),
  };
}

/** Validate against the selected country's pack. Returns the PATCH body or field errors. */
export function validateCompany(values: CompanyValues, pack: CountryPack | undefined) {
  const taxIds = Object.fromEntries((pack?.tax_ids ?? []).map((f) => [f.key, values.tax_ids[f.key] ?? ""]));
  const parsed = companySchema(pack).safeParse({ ...values, tax_ids: taxIds });
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const [k, msg] of Object.entries(fieldErrors(parsed.error))) {
      const key = k.startsWith("main_ports") ? "main_ports" : k;
      errors[key] ??= msg;
    }
    return { ok: false as const, errors };
  }
  return { ok: true as const, patch: parsed.data };
}

/**
 * Company identity fields. Tax ids are whatever the selected country pack lists
 * (IN → IEC/GSTIN/PAN, AE → TRN, US → EIN …); nothing here knows a specific country.
 */
export function CompanyFields({
  values,
  onChange,
  errors,
  packs,
  showTradingName = true,
}: {
  values: CompanyValues;
  onChange: (next: CompanyValues) => void;
  errors: Record<string, string>;
  packs: CountryPack[];
  showTradingName?: boolean;
}) {
  const pack = packs.find((p) => p.code === values.country);
  const set = <K extends keyof CompanyValues>(k: K, v: CompanyValues[K]) => onChange({ ...values, [k]: v });

  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-3.5">
      <Field label="Legal name" error={errors.legal_name}>
        {(a) => <TextInput {...a} value={values.legal_name} onChange={(e) => set("legal_name", e.target.value)} autoComplete="organization" />}
      </Field>
      {showTradingName && (
        <Field label="Trading name" hint="Shown in the app and on emails" error={errors.trading_name}>
          {(a) => <TextInput {...a} value={values.trading_name} onChange={(e) => set("trading_name", e.target.value)} />}
        </Field>
      )}
      <Field label="Country" hint={pack ? `Uses the ${pack.name} pack` : undefined} error={errors.country}>
        {(a) => (
          <Select {...a} value={values.country} onChange={(e) => set("country", e.target.value)}>
            {packs.map((p) => (
              <option key={p.code} value={p.code}>
                {p.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {pack?.tax_ids.map((f) => (
        <Field key={`${pack.code}-${f.key}`} label={f.required ? f.label : `${f.label} (optional)`} hint={f.hint} error={errors[`tax_ids.${f.key}`]}>
          {(a) => (
            <TextInput
              {...a}
              className="mono uppercase"
              value={values.tax_ids[f.key] ?? ""}
              placeholder={f.placeholder}
              spellCheck={false}
              autoCapitalize="characters"
              onChange={(e) => set("tax_ids", { ...values.tax_ids, [f.key]: e.target.value })}
            />
          )}
        </Field>
      ))}
      <Field label="Registered address" error={errors.address}>
        {(a) => <TextInput {...a} value={values.address} onChange={(e) => set("address", e.target.value)} autoComplete="street-address" />}
      </Field>
      <Field label="Main ports" hint={pack ? `UN/LOCODEs, e.g. ${pack.ports.map((p) => p.code).slice(0, 3).join(", ")}` : "UN/LOCODEs"} error={errors.main_ports}>
        {(a) => <TextInput {...a} className="mono uppercase" value={values.main_ports} onChange={(e) => set("main_ports", e.target.value)} spellCheck={false} />}
      </Field>
    </div>
  );
}
