"use client";

// LC-03a Terms: the MT700 fields grouped (parties, amount and tolerance, dates, shipment, goods, documents,
// conditions, charges), each with its SWIFT tag; edited in place with If-Match, only changed fields sent.
import { useMemo } from "react";
import type { ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { versionOf } from "@/lib/api/core/etag";
import { useT } from "@/lib/i18n";
import { Callout } from "@/components/ui";
import { DateText, FieldList, InlineField, NotStated, formatDecimal, useRecordWrite, type FieldSpec } from "@/components/patterns";
import { LC_DOMAIN, TERM_GROUPS, lcKeys, isEnded, lettersOfCreditApi, termIssues, termsPatch, type LetterOfCredit, type TermField } from "@/lib/api/lc";
import { Panel } from "@/components/customs/shared";

const DATE_FIELDS = new Set<TermField>(["issue_date", "expiry_date", "latest_shipment_date"]);
const DECIMAL_FIELDS = new Set<TermField>(["amount", "tolerance_plus_pct", "tolerance_minus_pct"]);
const LONG_FIELDS = new Set<TermField>(["applicant", "beneficiary", "issuing_bank", "advise_through", "reimbursing_bank", "goods_description", "documents_required_text", "additional_conditions_text", "charges", "instructions", "sender_to_receiver", "additional_amounts", "shipment_period", "presentation_text", "partial_shipments_text", "transhipment_text", "available_with_by", "drawee", "mixed_payment", "deferred_payment"]);
const TERM_SELECT = new Set<TermField>(["partial_shipments", "transhipment"]);

export function useLcWrite(lc: LetterOfCredit | undefined) {
  const t = useT("lc");
  const client = useQueryClient();
  const fields = useMemo(() => TERM_GROUPS.flatMap((g) => g.fields.map((f) => ({ key: f.field, label: t(`terms.fields.${f.field}`) }))), [t]);
  return useRecordWrite<LetterOfCredit>({
    record: lc,
    noun: t("record.noun"),
    fields,
    save: (patch, ifMatch) => lettersOfCreditApi.update(lc!.id, termsPatch(lc as unknown as Record<TermField, unknown>, patch as Record<TermField, unknown>), versionOf(ifMatch) ?? lc!.version),
    reload: () => lettersOfCreditApi.get(lc!.id),
    onSaved: (saved) => {
      client.setQueryData(lcKeys.detail(saved.id), saved);
      void client.invalidateQueries({ queryKey: LC_DOMAIN });
    },
  });
}

export function TermsTab({ lc, readOnly, write }: { lc: LetterOfCredit; readOnly: boolean; write: ReturnType<typeof useLcWrite> }) {
  const t = useT("lc");
  const ended = isEnded(lc.status);
  const ro = readOnly || ended;
  const value = (f: TermField) => (lc as unknown as Record<string, unknown>)[f];

  const display = (f: TermField): ReactNode => {
    const v = value(f);
    if (v === null || v === undefined || v === "") return <NotStated />;
    if (DATE_FIELDS.has(f)) return <DateText value={String(v)} />;
    if (f === "amount") return <span className="mono">{formatDecimal(String(v), { scale: 2 })} {lc.currency}</span>;
    if (f === "tolerance_plus_pct" || f === "tolerance_minus_pct") return <span className="mono">{String(v)}%</span>;
    if (f === "presentation_days") return t("create.days", { n: Number(v) });
    if (TERM_SELECT.has(f)) return t(`terms.shipmentTerm.${v as "allowed" | "not_allowed" | "conditional"}`);
    if (f === "currency" || f === "lc_number") return <span className="mono">{String(v)}</span>;
    return <span className="mono whitespace-pre-wrap break-words text-[12.5px] leading-[1.55]" dir="ltr">{String(v)}</span>;
  };

  const editor = (f: TermField): Omit<FieldSpec, "name" | "label"> => {
    const issue = (raw: string) => {
      const code = termIssues({ ...(lc as unknown as Record<TermField, unknown>), [f]: raw }).find((i) => i.field === f)?.code;
      return code ? t(`terms.issues.${code}`) : null;
    };
    if (DATE_FIELDS.has(f)) return { type: "date", required: f === "expiry_date", validate: issue };
    if (DECIMAL_FIELDS.has(f)) return { type: "decimal", scale: f === "amount" ? 3 : 2, required: f === "amount", validate: issue };
    if (f === "presentation_days") return { type: "number", min: "1", max: "999", validate: issue };
    if (TERM_SELECT.has(f)) return { type: "select", options: (["allowed", "not_allowed", "conditional"] as const).map((v) => ({ value: v, label: t(`terms.shipmentTerm.${v}`) })) };
    if (LONG_FIELDS.has(f)) return { type: "textarea" };
    return { type: "text", required: f === "lc_number" || f === "currency", validate: issue };
  };

  return (
    <div className="flex flex-col gap-5">
      {lc.parse_warnings.length > 0 && (
        <Callout tone="warn" title={t("terms.parseWarnings")}>
          <ul className="m-0 list-none p-0">
            {lc.parse_warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </Callout>
      )}
      <div className="grid gap-5 2xl:grid-cols-2">
        {TERM_GROUPS.map((g) => (
          <Panel key={g.key} title={t(`terms.groups.${g.key}`)} description={g.key === "documents" || g.key === "conditions" ? t("terms.staleWarning") : undefined} bodyClassName="px-4 py-1 md:px-5">
            <FieldList>
              {g.fields
                .filter((f) => !ro || (value(f.field) !== null && value(f.field) !== undefined && value(f.field) !== "") || ["lc_number", "amount", "expiry_date", "currency"].includes(f.field))
                .map((f) => (
                  <InlineField
                    key={f.field}
                    label={`${t(`terms.fields.${f.field}`)} · ${f.tag}`}
                    value={value(f.field) === null || value(f.field) === undefined ? "" : String(value(f.field))}
                    display={display(f.field)}
                    field={editor(f.field)}
                    readOnly={ro}
                    className="max-md:grid-cols-1 max-md:gap-0 max-md:py-2 max-md:[&>dt]:pt-0"
                    onSave={async (v) => {
                      const next = v === "" ? null : f.field === "presentation_days" ? Number(v) : v;
                      const saved = await write.save({ [f.field]: next } as Partial<LetterOfCredit>);
                      if (!saved) throw new Error(t("terms.notSaved"));
                    }}
                  />
                ))}
            </FieldList>
          </Panel>
        ))}
      </div>
    </div>
  );
}
