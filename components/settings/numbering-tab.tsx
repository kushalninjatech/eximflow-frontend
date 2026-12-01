"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { errorMessage } from "@/lib/api/core";
import { packFor, useCountryPacks, useNumberingSeries, useSaveNumberingSeries, useTenant, type NumberingSeries, type YearFormat } from "@/lib/api/settings";
import { YEAR_FORMATS, previewNumber } from "@/lib/api/settings/numbering";
import { fieldErrors, seriesSchema } from "@/lib/api/settings/validation";
import { cn } from "@/lib/cn";
import { ErrorState, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { SaveBar, SectionHead, inputClass, selectClass } from "./form";

type Draft = Omit<NumberingSeries, "padding" | "next_number"> & { padding: string; next_number: string };

const toDrafts = (s: NumberingSeries[]): Draft[] => s.map((x) => ({ ...x, padding: String(x.padding), next_number: String(x.next_number) }));

const COLS = "md:grid-cols-[minmax(0,1.3fr)_96px_150px_72px_72px_104px_minmax(0,1.2fr)]";

export function NumberingTab() {
  const series = useNumberingSeries();
  const tenant = useTenant();
  const packs = useCountryPacks();
  const fiscal = tenant.data ? (packFor(packs.data, tenant.data.country)?.fiscal_year_start_month ?? 1) : 1;

  return (
    <section className="flex flex-col gap-3.5">
      <SectionHead
        title="Numbering series"
        description={
          fiscal > 1
            ? `How document numbers are built. Financial-year series follow your country pack (starts in ${new Date(Date.UTC(2026, fiscal - 1, 1)).toLocaleString("en-GB", { month: "long", timeZone: "UTC" })}).`
            : "How document numbers are built. The preview shows the next number each series will issue."
        }
      />
      {series.isError ? (
        <ErrorState error={series.error} onRetry={() => series.refetch()} />
      ) : !series.data || !tenant.data || !packs.data ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : series.data.length === 0 ? null : (
        <SeriesForm key={series.dataUpdatedAt} series={series.data} fiscal={fiscal} />
      )}
    </section>
  );
}

/** Visible short label on phones ("Prefix"); the accessible name keeps the document ("Proforma invoice prefix"). */
function Cell({ doc, label, htmlFor, children, className }: { doc: string; label: string; htmlFor: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <label htmlFor={htmlFor} className="text-[12px] text-ink-4 md:sr-only">
        <span className="sr-only">{doc} </span>
        {label}
      </label>
      {children}
    </div>
  );
}

function SeriesForm({ series, fiscal }: { series: NumberingSeries[]; fiscal: number }) {
  const toast = useToast();
  const save = useSaveNumberingSeries();
  const initial = toDrafts(series);
  const [rows, setRows] = useState<Draft[]>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const dirty = JSON.stringify(rows) !== JSON.stringify(initial);
  const today = new Date();

  const update = (id: string, patch: Partial<Draft>) => {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith(`${id}.`))));
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const out: NumberingSeries[] = [];
    for (const r of rows) {
      const res = seriesSchema.safeParse(r);
      if (!res.success) {
        for (const [k, m] of Object.entries(fieldErrors(res.error))) errs[`${r.id}.${k}`] = m;
      } else out.push({ ...r, prefix: res.data.prefix.toUpperCase(), padding: res.data.padding, next_number: res.data.next_number });
    }
    setErrors(errs);
    if (Object.keys(errs).length) {
      toast("Check the highlighted series", { tone: "block" });
      return;
    }
    save.mutate(out, {
      onSuccess: () => toast("Numbering series saved"),
      onError: (err) => toast(errorMessage(err), { tone: "block" }),
    });
  };

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="overflow-hidden rounded-card border border-hairline">
        <div className={cn("grid gap-3 bg-subtle px-4 py-2.5 text-[12px] text-ink-4 max-md:hidden", COLS)}>
          <span>Document</span>
          <span>Prefix</span>
          <span>Year</span>
          <span>Separator</span>
          <span>Digits</span>
          <span>Next number</span>
          <span>Preview</span>
        </div>
        <ul className="m-0 list-none p-0">
          {rows.map((r) => {
            const id = (k: string) => `ser-${r.id}-${k}`;
            const err = (k: string) => errors[`${r.id}.${k}`];
            const preview = previewNumber(
              { prefix: r.prefix.toUpperCase(), year_format: r.year_format, separator: r.separator, padding: Number(r.padding) || 1, next_number: Number(r.next_number) || 0 },
              today,
              fiscal,
            );
            const rowErrors = ["prefix", "padding", "next_number"].map(err).filter(Boolean);
            return (
              <li key={r.id} className="border-t border-canvas px-4 py-3 first:border-t-0">
                <div className={cn("grid grid-cols-2 gap-3 md:items-center", COLS)}>
                  <div className="col-span-2 min-w-0 md:col-span-1">
                    <span className="block font-medium">{r.document}</span>
                    <span className="block text-[12px] text-ink-4">
                      Last issued <span className="mono">{r.last_used}</span> · {r.reset === "yearly" ? "resets each year" : "never resets"}
                    </span>
                  </div>
                  <Cell doc={r.document} label="Prefix" htmlFor={id("prefix")}>
                    <input
                      id={id("prefix")}
                      value={r.prefix}
                      onChange={(e) => update(r.id, { prefix: e.target.value })}
                      aria-invalid={err("prefix") ? true : undefined}
                      className={cn(inputClass, "mono uppercase")}
                      spellCheck={false}
                    />
                  </Cell>
                  <Cell doc={r.document} label="Year" htmlFor={id("year")}>
                    <select id={id("year")} value={r.year_format} onChange={(e) => update(r.id, { year_format: e.target.value as YearFormat })} className={selectClass}>
                      {YEAR_FORMATS.map((y) => (
                        <option key={y.key} value={y.key}>
                          {y.label}
                        </option>
                      ))}
                    </select>
                  </Cell>
                  <Cell doc={r.document} label="Separator" htmlFor={id("sep")}>
                    <select id={id("sep")} value={r.separator} onChange={(e) => update(r.id, { separator: e.target.value as Draft["separator"] })} className={cn(selectClass, "mono")}>
                      <option value="/">/</option>
                      <option value="-">-</option>
                    </select>
                  </Cell>
                  <Cell doc={r.document} label="Digits" htmlFor={id("padding")}>
                    <input
                      id={id("padding")}
                      inputMode="numeric"
                      value={r.padding}
                      onChange={(e) => update(r.id, { padding: e.target.value })}
                      aria-invalid={err("padding") ? true : undefined}
                      className={cn(inputClass, "mono")}
                    />
                  </Cell>
                  <Cell doc={r.document} label="Next number" htmlFor={id("next")}>
                    <input
                      id={id("next")}
                      inputMode="numeric"
                      value={r.next_number}
                      onChange={(e) => update(r.id, { next_number: e.target.value })}
                      aria-invalid={err("next_number") ? true : undefined}
                      className={cn(inputClass, "mono")}
                    />
                  </Cell>
                  <div className="col-span-2 flex min-w-0 items-center gap-2 md:col-span-1">
                    <span className="text-[12px] text-ink-4 md:sr-only">Next:</span>
                    <output aria-label={`Next ${r.document} number`} className="mono truncate rounded-md bg-canvas px-2 py-1 text-[13px] text-ink">
                      {preview}
                    </output>
                  </div>
                </div>
                {rowErrors.length > 0 && (
                  <p role="alert" className="m-0 mt-2 text-[12.5px] text-block-ink">
                    {rowErrors.join(" · ")}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <SaveBar dirty={dirty} saving={save.isPending} onReset={() => { setRows(initial); setErrors({}); }} label="Save series" />
    </form>
  );
}
