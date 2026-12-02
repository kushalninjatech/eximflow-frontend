"use client";

// DOC-09 Consistency view
// One shipment's documents side by side, field by field: the records, the letter of credit, the invoice, packing
// list, BL, certificates and the export declaration. Mismatches first. Click a cell to open the document; select
// a row for its findings with accept / dismiss / request correction. Run the check by hand, or with AI.
import Link from "next/link";
import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/format";
import { useAiFeature } from "@/lib/api/me";
import { usePermission } from "@/lib/permissions";
import { FocusBar } from "@/components/shell/focus-shell";
import { useBreadcrumb } from "@/components/shell/shell-context";
import { ErrorPanel, StatusText, usePhone } from "@/components/patterns";
import { Button, Segmented } from "@/components/ui";
import { IconCheckCircle, IconRefresh, IconSpark } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import { useAiCheckShipment, useConsistency, useDiscrepancies, useRecordBrief, useRunShipmentCheck, type ConsistencyMatrix, type ConsistencyRow, type ConsistencySourceColumn } from "@/lib/api/documents";
import { SEVERITY_TONE, humanSource } from "@/lib/api/documents/logic";
import { DiscrepancyCard } from "./discrepancies";
import { useDocT, useErrorCopy, useTypeNames } from "./shared";

type Filter = "problems" | "all";

const CELL: Record<string, string> = {
  match: "text-ink-2",
  mismatch_blocking: "bg-block-tint text-block-ink font-medium",
  mismatch_warning: "bg-warn-tint text-warn-ink font-medium",
  mismatch_info: "bg-subtle text-ink-2",
  missing: "text-ink-4 italic",
  not_applicable: "text-ink-5",
};

export function ConsistencyScreen({ shipmentId }: { shipmentId: string }) {
  const t = useDocT();
  const brief = useRecordBrief("shipment", shipmentId);
  const id = brief.data?.id ?? (brief.isFetched ? shipmentId : null);
  const matrix = useConsistency(id);
  useBreadcrumb(brief.data ? t("consistency.crumb", { ref: brief.data.ref }) : null);

  return (
    <div data-screen="DOC-09" className="flex min-h-dvh flex-col">
      <FocusBar title={brief.data ? t("consistency.title", { ref: brief.data.ref }) : t("consistency.titlePlain")} subtitle={brief.data?.party_name ?? undefined} doneHref={id ? `/documents?shipment=${id}` : "/documents"} />
      {matrix.error ? (
        <div className="mx-auto w-full max-w-xl p-6">
          <ErrorPanel error={matrix.error} onRetry={() => matrix.refetch()} />
        </div>
      ) : !matrix.data || !id ? (
        <div className="flex flex-col gap-3 p-4" aria-busy="true">
          <span className="skeleton h-12 rounded-card" />
          <span className="skeleton h-[420px] rounded-card" />
        </div>
      ) : (
        <Matrix shipmentId={id} m={matrix.data} />
      )}
    </div>
  );
}

function Matrix({ shipmentId, m }: { shipmentId: string; m: ConsistencyMatrix }) {
  const t = useDocT();
  const toast = useToast();
  const errorText = useErrorCopy();
  const typeName = useTypeNames();
  const phone = usePhone();
  const checking = useAiFeature("document_check");
  const canTrade = usePermission("trade:write");
  const run = useRunShipmentCheck(shipmentId);
  const ai = useAiCheckShipment(shipmentId);
  const discrepancies = useDiscrepancies({ shipment_id: shipmentId }, { limit: 200 });
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<string | null>(m.rows.find((r) => r.state === "mismatch")?.field_key ?? null);

  const byId = useMemo(() => new Map(discrepancies.items.map((d) => [d.id, d])), [discrepancies.items]);
  const rows = useMemo(() => {
    const rank = (r: ConsistencyRow) => (r.state === "mismatch" ? (r.severity === "blocking" ? 0 : r.severity === "warning" ? 1 : 2) : r.state === "missing" ? 3 : 4);
    const sorted = [...m.rows].sort((a, b) => rank(a) - rank(b));
    return filter === "problems" ? sorted.filter((r) => r.state !== "match") : sorted;
  }, [m.rows, filter]);
  const row = m.rows.find((r) => r.field_key === selected) ?? null;

  const sourceLabel = (src: string) => (src === "MASTER" ? t("consistency.sources.master") : src === "LC" ? t("consistency.sources.lc") : capital(humanSource(src)));
  const colLabel = (c: ConsistencySourceColumn) => (c.document_type_code ? typeName(c.document_type_code) : sourceLabel(c.source));
  const cellClass = (r: ConsistencyRow, state: string) => CELL[state === "mismatch" ? `mismatch_${r.severity ?? "warning"}` : state] ?? "";

  const runCheck = () => run.mutate(undefined, { onSuccess: (r) => toast(t("review.checked", { count: r.blocking_count + r.warning_count })), onError: (e) => toast(errorText(e), { tone: "block" }) });
  const runAi = () =>
    ai.mutate(undefined, {
      onSuccess: (w) => {
        const drafted = w.corrections.filter((c) => c.approval_id).length;
        const equivalent = w.ai_reviews.filter((r) => r.equivalent).length;
        toast(t("review.aiChecked", { open: w.check_run.blocking_count + w.check_run.warning_count }), { description: [equivalent ? t("consistency.equivalent", { count: equivalent }) : null, drafted ? t("review.aiDrafted", { count: drafted }) : null].filter(Boolean).join(" ") || undefined });
      },
      onError: (e) => toast(errorText(e), { tone: "block" }),
    });

  const detail = row && (
    <section aria-label={t("consistency.detail", { field: row.label })} className="flex min-w-0 flex-col gap-3 rounded-card border border-hairline bg-panel p-4 shadow-raise">
      <header className="flex items-start justify-between gap-2">
        <div>
          <h2 className="m-0 text-[15px] font-semibold text-ink">{row.label}</h2>
          <p className="m-0 text-[12.5px] text-ink-4">{t("consistency.reference", { source: sourceLabel(row.reference) })}</p>
        </div>
        <RowState row={row} />
      </header>
      <dl className={cn("m-0 flex flex-col divide-y divide-line-soft rounded-control border border-line-soft", phone && "hidden")}>
        {m.columns.map((c) => {
          const cell = row.cells[c.source];
          if (!cell || cell.state === "not_applicable") return null;
          return (
            <div key={c.source} className={cn("flex items-start justify-between gap-3 px-3 py-2", cell.state === "mismatch" && cellClass(row, "mismatch"))}>
              <dt className={cn("shrink-0 text-[12.5px]", cell.state !== "mismatch" && "text-ink-4")}>{colLabel(c)}</dt>
              <dd className={cn("m-0 min-w-0 text-end text-[12.5px] [overflow-wrap:anywhere]", looksCoded(cell.value) && "mono")}>
                {cell.document_id ? (
                  <Link href={`/documents/${cell.document_id}`} className="hit-y text-inherit hover:underline">
                    {cell.value ?? t("findings.notStated")}
                  </Link>
                ) : (
                  (cell.value ?? t("findings.notStated"))
                )}
              </dd>
            </div>
          );
        })}
      </dl>
      {row.discrepancy_ids.length === 0 ? (
        <p className="m-0 text-[12.5px] text-ink-4">{row.state === "match" ? t("consistency.agrees") : t("consistency.noFinding")}</p>
      ) : (
        row.discrepancy_ids.map((did) => {
          const d = byId.get(did);
          return d ? <DiscrepancyCard key={did} d={d} /> : <span key={did} className="skeleton h-24 rounded-card" />;
        })
      )}
    </section>
  );

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-line-soft bg-panel px-4 py-3 md:px-5">
        <dl className="m-0 flex items-center gap-4 text-[13px]">
          {(["mismatch", "missing", "match"] as const).map((k) => (
            <div key={k} className="flex items-baseline gap-1.5">
              <dd className={cn("m-0 text-[18px] font-semibold tabular", k === "mismatch" && m.counts.mismatch ? "text-block-ink" : k === "missing" && m.counts.missing ? "text-warn-ink" : "text-ink")}>{m.counts[k]}</dd>
              <dt className="text-ink-4">{t(`consistency.counts.${k}`)}</dt>
            </div>
          ))}
        </dl>
        <span className="text-[12.5px] text-ink-4">{t("consistency.computed", { when: formatRelative(m.computed_at) })}</span>
        <span className="ms-auto flex flex-wrap items-center gap-2">
          <Segmented<Filter> value={filter} onChange={setFilter} label={t("consistency.filter")} items={[{ key: "all", label: t("consistency.all") }, { key: "problems", label: t("consistency.problems"), count: m.counts.mismatch + m.counts.missing }]} />
          {canTrade && (
            <Button variant="secondary" icon={<IconRefresh size={14} />} onClick={runCheck} loading={run.isPending}>
              {t("review.runCheck")}
            </Button>
          )}
          {canTrade && checking.enabled && (
            <Button variant="ai" icon={<IconSpark size={14} />} onClick={runAi} loading={ai.isPending}>
              {t("review.checkWithAi")}
            </Button>
          )}
        </span>
      </div>

      <main className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-3 bg-canvas p-3 md:p-4 xl:grid-cols-[minmax(0,1fr)_380px] ultra:grid-cols-[minmax(0,1fr)_440px]">
        {rows.length === 0 ? (
          <p className="m-0 flex items-center justify-center gap-2 rounded-card border border-ok-line bg-ok-tint p-8 text-[14px] text-ok-ink">
            <IconCheckCircle size={16} />
            {t("consistency.allAgree")}
          </p>
        ) : phone ? (
          <ul className="m-0 flex min-w-0 list-none flex-col gap-2 p-0" aria-label={t("consistency.matrix")}>
            {rows.map((r) => (
              <li key={r.field_key}>
                <button type="button" onClick={() => setSelected(r.field_key === selected ? null : r.field_key)} aria-expanded={selected === r.field_key} className="flex w-full min-w-0 flex-col gap-2 rounded-card border border-hairline bg-panel p-3 text-start shadow-raise">
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-[14px] font-medium text-ink">{r.label}</span>
                    <RowState row={r} />
                  </span>
                  {r.state !== "match" && (
                    <span className="flex min-w-0 flex-col gap-1">
                      {m.columns
                        .filter((c) => r.cells[c.source] && r.cells[c.source].state !== "not_applicable")
                        .map((c) => (
                          <span key={c.source} className={cn("flex justify-between gap-3 rounded px-1.5 py-0.5 text-[12.5px]", cellClass(r, r.cells[c.source].state))}>
                            <span className={cn("shrink-0", r.cells[c.source].state !== "mismatch" && "text-ink-4")}>{colLabel(c)}</span>
                            <span className={cn("min-w-0 truncate", looksCoded(r.cells[c.source].value) && "mono")}>{r.cells[c.source].value ?? t("findings.notStated")}</span>
                          </span>
                        ))}
                    </span>
                  )}
                </button>
                {selected === r.field_key && <div className="mt-2 min-w-0">{detail}</div>}
              </li>
            ))}
          </ul>
        ) : (
          <div className="min-w-0 overflow-hidden rounded-card border border-hairline bg-panel shadow-raise">
            <div className="max-h-[calc(100dvh-180px)] overflow-auto">
              <table className="w-full border-separate border-spacing-0 text-[12.5px]" aria-label={t("consistency.matrix")}>
                <thead>
                  <tr>
                    <th scope="col" className="sticky start-0 top-0 z-20 min-w-[180px] border-b border-e border-line-soft bg-subtle px-3 py-2 text-start text-[12px] font-medium text-ink-3">
                      {t("consistency.field")}
                    </th>
                    {m.columns.map((c) => (
                      <th key={c.source} scope="col" className="sticky top-0 z-10 min-w-[150px] border-b border-line-soft bg-subtle px-3 py-2 text-start align-bottom font-medium">
                        <span className="block text-[12px] text-ink-2">{colLabel(c)}</span>
                        {c.doc_number &&
                          (c.document_id ? (
                            <Link href={`/documents/${c.document_id}`} className="hit-y mono block truncate text-[11.5px] font-normal text-action hover:underline">
                              {c.doc_number}
                            </Link>
                          ) : (
                            <span className="mono block truncate text-[11.5px] font-normal text-ink-4">{c.doc_number}</span>
                          ))}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const on = selected === r.field_key;
                    return (
                      <tr key={r.field_key} aria-selected={on} className={cn("group", on && "[&>*]:bg-action-tint/50")}>
                        <th scope="row" className="sticky start-0 z-[5] border-b border-e border-line-soft bg-panel p-0 text-start font-normal group-hover:bg-subtle">
                          <button type="button" onClick={() => setSelected(on ? null : r.field_key)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-start touch:min-h-11">
                            <span className="text-[13px] font-medium text-ink">{r.label}</span>
                            <RowState row={r} compact />
                          </button>
                        </th>
                        {m.columns.map((c) => {
                          const cell = r.cells[c.source];
                          if (!cell || cell.state === "not_applicable")
                            return (
                              <td key={c.source} className="border-b border-line-soft px-3 py-2 text-ink-6">
                                —
                              </td>
                            );
                          const text = cell.value ?? t("findings.notStated");
                          return (
                            <td key={c.source} className={cn("max-w-[260px] border-b border-line-soft px-3 py-2 align-top", cellClass(r, cell.state))}>
                              {cell.document_id ? (
                                <Link href={`/documents/${cell.document_id}`} title={text} className={cn("hit-y line-clamp-3 text-inherit [overflow-wrap:anywhere] hover:underline", looksCoded(cell.value) && "mono")}>
                                  {text}
                                </Link>
                              ) : (
                                <span title={text} className={cn("line-clamp-3 [overflow-wrap:anywhere]", looksCoded(cell.value) && "mono")}>
                                  {text}
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {!phone && (
          <div className="flex min-w-0 flex-col gap-3">
            {detail ?? (
              <p className="m-0 rounded-card border border-dashed border-line px-4 py-8 text-center text-[13px] text-ink-4">{t("consistency.pick")}</p>
            )}
          </div>
        )}
      </main>
    </>
  );
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Codes, numbers and dates read best in the mono face; names and addresses don't. */
const looksCoded = (v: string | null) => !!v && /^[\d\s.,:/+-]+$|^[A-Z0-9][A-Z0-9-/.]{3,}$/.test(v);

function RowState({ row, compact }: { row: ConsistencyRow; compact?: boolean }) {
  const t = useDocT();
  if (row.state === "match")
    return (
      <span className="inline-flex shrink-0 items-center gap-1 text-[12px] text-ok-ink">
        <IconCheckCircle size={13} />
        {!compact && t("consistency.state.match")}
      </span>
    );
  if (row.state === "missing") return <StatusText tone="warn">{t("consistency.state.missing")}</StatusText>;
  return <StatusText tone={SEVERITY_TONE[row.severity ?? "warning"]}>{t("consistency.state.mismatch")}</StatusText>;
}
