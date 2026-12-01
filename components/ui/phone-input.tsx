"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { useCountries, type CountryRead } from "@/lib/api/reference";
import { CodePicker } from "./code-picker";
import type { Option } from "./combobox";
import { Flag, countryName } from "./display";
import { useFieldControl, withField, type FieldProps } from "./field";
import { useUiT } from "./i18n";
import { InputBox } from "./text-input";

/** Digits only. */
const digits = (s: string) => s.replace(/\D/g, "");

/** The country whose calling code is the longest prefix of an E.164 number (ties: `prefer`). */
export function countryForNumber(e164: string, countries: Pick<CountryRead, "iso2" | "phone_prefix">[], prefer?: string): string | null {
  const d = digits(e164);
  let best: { iso2: string; len: number } | null = null;
  for (const c of countries) {
    const p = digits(c.phone_prefix ?? "");
    if (!p || !d.startsWith(p)) continue;
    if (!best || p.length > best.len || (p.length === best.len && c.iso2 === prefer)) best = { iso2: c.iso2, len: p.length };
  }
  return best?.iso2 ?? null;
}

/** E.164: "+" and 8–15 digits. */
export function isE164(v: string): boolean {
  return /^\+[1-9]\d{7,14}$/.test(v);
}

/** Group national digits for reading: "621 555 0142". */
export function groupNational(n: string): string {
  if (n.length <= 4) return n;
  if (n.length <= 7) return `${n.slice(0, 3)} ${n.slice(3)}`;
  if (n.length <= 10) return `${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`;
  return `${n.slice(0, 3)} ${n.slice(3, 7)} ${n.slice(7)}`;
}

export interface PhoneInputProps extends FieldProps {
  /** E.164 ("+496215550142") or "". */
  value: string;
  onChange: (value: string) => void;
  /** Country to start with when empty (workspace or party country). */
  defaultCountry?: string;
  disabled?: boolean;
  invalid?: boolean;
  placeholder?: string;
}

/** Phone in E.164 with a country picker (flag + calling code). Pasting "+49 621…" picks the country. */
export function PhoneInput(props: PhoneInputProps) {
  const { value, onChange, defaultCountry = "IN", disabled, placeholder } = props;
  const t = useUiT();
  const f = useFieldControl(props);
  const { data: countries } = useCountries();
  const list = useMemo(() => (countries ?? []).filter((c) => c.phone_prefix), [countries]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const detected = value ? countryForNumber(value, list, chosen ?? defaultCountry) : null;
  const iso = chosen && value && countryForNumber(value, list, chosen) === chosen ? chosen : (detected ?? chosen ?? defaultCountry);
  const country = list.find((c) => c.iso2 === iso);
  const prefix = digits(country?.phone_prefix ?? "");
  const national = value && digits(value).startsWith(prefix) ? digits(value).slice(prefix.length) : digits(value);
  const options: Option[] = useMemo(() => list.map((c) => ({ value: c.iso2, label: countryName(c.iso2), hint: c.phone_prefix ?? "", keywords: `${c.name} ${c.iso3}`, leading: <Flag country={c.iso2} size={16} /> })), [list]);
  const bad = touched && !!value && !isE164(value);
  const node = (
    <InputBox
      invalid={f.invalid || bad}
      disabled={disabled}
      className={cn(!props.label && props.className)}
      leading={
        <CodePicker
          label={t("phone.country")}
          value={iso}
          options={options}
          disabled={disabled}
          className="-ms-1.5"
          display={
            <span className="flex items-center gap-1.5">
              <Flag country={iso} size={16} />
              <span className="mono text-ink-3">{country?.phone_prefix ?? ""}</span>
            </span>
          }
          onChange={(c) => {
            setChosen(c);
            const p = digits(list.find((x) => x.iso2 === c)?.phone_prefix ?? "");
            onChange(national ? `+${p}${national}` : "");
          }}
        />
      }
    >
      <input
        id={f.id}
        type="tel"
        dir="ltr"
        inputMode="tel"
        autoComplete="tel-national"
        disabled={disabled}
        value={groupNational(national)}
        placeholder={placeholder ?? t("phone.placeholder")}
        aria-invalid={f.invalid || bad || undefined}
        aria-describedby={f.describedBy}
        onBlur={() => setTouched(true)}
        onChange={(e) => {
          const raw = e.target.value.trim();
          if (raw.startsWith("+") || raw.startsWith("00")) {
            const full = `+${digits(raw.replace(/^00/, ""))}`;
            const c = countryForNumber(full, list, iso);
            if (c) setChosen(c);
            onChange(digits(full) ? full : "");
            return;
          }
          const n = digits(raw).replace(/^0+/, "");
          onChange(n ? `+${prefix}${n}` : "");
        }}
        className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-[13.5px] tabular-nums text-ink outline-none placeholder:text-ink-5"
      />
    </InputBox>
  );
  return withField({ ...props, error: props.error ?? (bad ? t("phone.invalid") : undefined) }, f.id, node);
}
