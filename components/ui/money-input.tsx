"use client";

import { useMemo, useState } from "react";
import type { Money, Quantity } from "@/lib/api/core/types";
import { cn } from "@/lib/cn";
import { getLocaleContext } from "@/lib/locale-context";
import { useCurrencies, useUnits, type UnitKind } from "@/lib/api/reference";
import { CodePicker } from "./code-picker";
import type { Option } from "./combobox";
import { useFieldControl, withField, type FieldProps } from "./field";
import { useUiT } from "./i18n";
import { InputBox } from "./text-input";
import { exceedsScale, formatDecimal, mul, parseDecimal, round } from "./lib/decimal";
import { convertQuantity, currencySymbol, formatAmount, minorUnits, unitLabel } from "./lib/money";

export interface MoneyInputProps extends FieldProps {
  value: Money;
  onChange: (value: Money) => void;
  /** Lock the currency (e.g. it comes from the order). */
  currencyLocked?: boolean;
  /** Limit the currency list (workspace currencies). */
  currencies?: string[];
  /** Allow negatives (credit notes). */
  allowNegative?: boolean;
  /** Show the base-currency equivalent under the field. */
  base?: { currency: string; rate: string; date?: string };
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  /** Extra decimals (unit prices). Defaults to the currency's ISO minor units. */
  digits?: number;
}

/**
 * Amount + currency as a decimal string. Allowed decimals follow ISO 4217 (JPY 0, USD 2, BHD 3); more digits are an
 * error, never silently rounded. Shows grouped when not editing; ↑/↓ are not bound (money isn't stepped).
 */
export function MoneyInput(props: MoneyInputProps) {
  const { value, onChange, currencyLocked, currencies, allowNegative, base, placeholder, disabled, digits } = props;
  const t = useUiT();
  const locale = getLocaleContext().formatLocale;
  const f = useFieldControl(props);
  const [draft, setDraft] = useState<string | null>(null);
  const { data: all } = useCurrencies();
  const scale = digits ?? minorUnits(value.currency);
  const options: Option[] = useMemo(() => {
    const list = (all ?? []).filter((c) => !currencies || currencies.includes(c.code));
    const opts = list.map((c) => ({ value: c.code, label: c.name, hint: c.code, keywords: currencySymbol(c.code) }));
    return opts.length ? opts : [{ value: value.currency, label: value.currency, hint: value.currency }];
  }, [all, currencies, value.currency]);
  const shown = draft ?? (value.amount ? formatAmount(value.amount, value.currency, { locale, digits: Math.max(scale, value.amount.split(".")[1]?.length ?? 0) }) : "");
  const tooPrecise = !!value.amount && exceedsScale(value.amount, scale);
  const negative = !allowNegative && value.amount.startsWith("-");
  const error = props.error ?? (tooPrecise ? t("money.tooPrecise", { currency: value.currency, scale }) : negative ? t("money.noNegative") : undefined);
  const baseLine =
    base && value.amount && !tooPrecise && base.currency !== value.currency
      ? t("money.baseEquivalent", {
          amount: formatAmount(round(mul(value.amount, base.rate), minorUnits(base.currency)), base.currency, { locale }),
          currency: base.currency,
          rate: base.rate,
          date: base.date ?? "",
        })
      : null;
  const node = (
    <div className={cn("flex flex-col gap-1", !props.label && props.className)}>
      <InputBox
        invalid={f.invalid || !!error}
        disabled={disabled}
        leading={<span className="text-[13px] text-ink-4">{currencySymbol(value.currency, locale) !== value.currency ? currencySymbol(value.currency, locale) : ""}</span>}
        trailing={
          currencyLocked ? (
            <span className="mono text-[12.5px] text-ink-4">{value.currency}</span>
          ) : (
            <CodePicker label={t("money.currency")} value={value.currency} options={options} disabled={disabled} onChange={(c) => onChange({ amount: value.amount, currency: c })} className="-me-1.5" />
          )
        }
      >
        <input
          id={f.id}
          dir="ltr"
          inputMode="decimal"
          autoComplete="off"
          disabled={disabled}
          value={shown}
          placeholder={placeholder ?? (scale ? `0${formatDecimal("0.1", locale).slice(1, 2)}${"0".repeat(scale)}` : "0")}
          aria-invalid={f.invalid || !!error || undefined}
          aria-describedby={f.describedBy}
          onFocus={() => setDraft(value.amount ? formatDecimal(value.amount, locale, { grouping: false }) : "")}
          onBlur={() => setDraft(null)}
          onChange={(e) => {
            const text = e.target.value;
            setDraft(text);
            if (!text.trim()) onChange({ amount: "", currency: value.currency });
            else {
              const parsed = parseDecimal(text, locale);
              if (parsed !== null) onChange({ amount: parsed, currency: value.currency });
            }
          }}
          className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-end text-[13.5px] tabular-nums text-ink outline-none placeholder:text-ink-5"
        />
      </InputBox>
      {baseLine && (
        <span dir="ltr" className="text-end text-[12px] tabular-nums text-ink-4 rtl:text-start">
          {baseLine}
        </span>
      )}
    </div>
  );
  return withField({ ...props, error }, f.id, node);
}

export interface QuantityInputProps extends FieldProps {
  value: Quantity;
  onChange: (value: Quantity) => void;
  /** Unit kind to offer (weight, volume…); defaults to the current unit's kind. */
  kind?: UnitKind;
  /** Offer only these unit codes. */
  units?: string[];
  /** Convert the number when the unit changes (18.4 MT → 18,400 kg). Default true. */
  convertOnUnitChange?: boolean;
  /** Max fraction digits (3 for MT is common). */
  scale?: number;
  disabled?: boolean;
  invalid?: boolean;
  placeholder?: string;
}

/** Value + unit with exact conversions; equivalents shown under the field. */
export function QuantityInput(props: QuantityInputProps) {
  const { value, onChange, kind, units, convertOnUnitChange = true, scale, disabled, placeholder } = props;
  const t = useUiT();
  const locale = getLocaleContext().formatLocale;
  const f = useFieldControl(props);
  const [draft, setDraft] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const { data: all } = useUnits();
  const current = all?.find((u) => u.code === value.unit);
  const options: Option[] = useMemo(() => {
    const k = kind ?? current?.kind;
    return (all ?? []).filter((u) => (units ? units.includes(u.code) : !k || u.kind === k)).map((u) => ({ value: u.code, label: u.name, hint: unitLabel(u.code), keywords: u.code }));
  }, [all, kind, current?.kind, units]);
  const tooPrecise = scale !== undefined && !!value.value && exceedsScale(value.value, scale);
  const error = props.error ?? (tooPrecise ? t("input.tooManyDecimals", { scale }) : undefined);
  const equivalents = value.value && !tooPrecise
    ? options
        .filter((o) => o.value !== value.unit && ["KGM", "TNE", "LBR", "MTQ", "LTR", "FTQ", "MTR", "FOT"].includes(o.value))
        .slice(0, 2)
        .map((o) => {
          const v = convertQuantity(value.value, value.unit, o.value, 3);
          return v ? `${formatDecimal(v, locale, { maxDigits: 3 })} ${unitLabel(o.value)}` : null;
        })
        .filter(Boolean)
    : [];
  const node = (
    <div className={cn("flex flex-col gap-1", !props.label && props.className)}>
      <InputBox
        invalid={f.invalid || !!error}
        disabled={disabled}
        trailing={
          <CodePicker
            label={t("quantity.unit")}
            value={value.unit}
            options={options.length ? options : [{ value: value.unit, label: value.unit, hint: unitLabel(value.unit) }]}
            display={<span className="mono">{unitLabel(value.unit)}</span>}
            disabled={disabled}
            className="-me-1.5"
            onChange={(u) => {
              const conv = convertOnUnitChange && value.value ? convertQuantity(value.value, value.unit, u, scale ?? 6) : null;
              if (conv !== null) setNote(t("quantity.converted", { from: `${formatDecimal(value.value, locale)} ${unitLabel(value.unit)}` }));
              else setNote(null);
              onChange({ value: conv ?? value.value, unit: u });
            }}
          />
        }
      >
        <input
          id={f.id}
          dir="ltr"
          inputMode="decimal"
          autoComplete="off"
          disabled={disabled}
          placeholder={placeholder ?? "0"}
          value={draft ?? (value.value ? formatDecimal(value.value, locale) : "")}
          aria-invalid={f.invalid || !!error || undefined}
          aria-describedby={f.describedBy}
          onFocus={() => setDraft(value.value ? formatDecimal(value.value, locale, { grouping: false }) : "")}
          onBlur={() => setDraft(null)}
          onChange={(e) => {
            setDraft(e.target.value);
            setNote(null);
            if (!e.target.value.trim()) onChange({ value: "", unit: value.unit });
            else {
              const parsed = parseDecimal(e.target.value, locale);
              if (parsed !== null) onChange({ value: parsed, unit: value.unit });
            }
          }}
          className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-end text-[13.5px] tabular-nums text-ink outline-none placeholder:text-ink-5"
        />
      </InputBox>
      {(note || equivalents.length > 0) && (
        <span className="flex justify-end gap-2 text-[12px] tabular-nums text-ink-4" aria-live="polite">
          {note && <span className="text-action">{note}</span>}
          {equivalents.length > 0 && <span>= {equivalents.join(" · ")}</span>}
        </span>
      )}
    </div>
  );
  return withField({ ...props, error }, f.id, node);
}
