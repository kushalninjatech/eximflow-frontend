"use client";

import { useId, useImperativeHandle, useRef, useState, type DragEvent, type Ref } from "react";
import { errorMessage } from "@/lib/api/core";
import {
  mappingSummary,
  useConfirmMapping,
  useConnect,
  useConnections,
  useUploadImport,
  validateMapping,
  type ColumnMapping,
  type ImportKind,
  type ImportProposal,
  type ImportResult,
} from "@/lib/api/onboarding";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { IconCheck, IconUpload } from "@/components/ui/icons";
import { AiMark, Segmented } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { StepHeading } from "./step-heading";
import type { StepHandle } from "./steps";

const SKIP = "__skip";
const KINDS: { key: ImportKind; label: string }[] = [
  { key: "parties", label: "Parties" },
  { key: "products", label: "Products" },
];

type Choices = Record<string, string | null>;

/** Select value for a column: the person's choice, else the AI proposal, else "" (pick one). */
export function selectValue(c: ColumnMapping, choices: Choices): string {
  if (c.column in choices) return choices[c.column] ?? SKIP;
  if (c.target) return c.target;
  return c.status === "needs_choice" ? "" : SKIP;
}

export function ImportStep({ ref }: { ref?: Ref<StepHandle> }) {
  const toast = useToast();
  const upload = useUploadImport();
  const confirm = useConfirmMapping();
  const [kind, setKind] = useState<ImportKind>("parties");
  const [proposal, setProposal] = useState<ImportProposal | null>(null);
  const [choices, setChoices] = useState<Choices>({});
  const [errors, setErrors] = useState<string[]>([]);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputId = useId();
  const fileRef = useRef<HTMLInputElement>(null);

  const startUpload = (file: File | undefined) => {
    if (!file) return;
    setErrors([]);
    setResult(null);
    setChoices({});
    setProposal(null);
    upload.mutate(
      { file, kind },
      {
        onSuccess: (p) => setProposal(p),
        onError: (e) => toast(errorMessage(e), { tone: "block" }),
      },
    );
  };

  const onConfirm = async (): Promise<boolean> => {
    if (!proposal) return true;
    const errs = validateMapping(proposal.columns, choices, proposal.targets);
    setErrors(errs);
    if (errs.length) return false;
    const mapping = Object.fromEntries(proposal.columns.map((c) => [c.column, c.column in choices ? choices[c.column] : c.target]));
    try {
      const r = await confirm.mutateAsync({ id: proposal.id, mapping });
      setResult(r);
      setProposal(null);
      toast(`Imported ${formatNumber(r.imported)} ${r.kind}${r.skipped_duplicates ? ` · ${r.skipped_duplicates} duplicates skipped` : ""}`);
      return true;
    } catch (e) {
      toast(errorMessage(e), { tone: "block" });
      return false;
    }
  };

  useImperativeHandle(ref, () => ({
    submit: async () => {
      if (!proposal) return true;
      // Continue with an unconfirmed mapping = confirm it first.
      return onConfirm();
    },
  }));

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    startUpload(e.dataTransfer.files?.[0]);
  };

  const summary = proposal ? mappingSummary(proposal.columns, proposal.targets, proposal.duplicates, proposal.kind) : null;

  return (
    <section className="flex animate-up flex-col gap-[18px]">
      <StepHeading title="Bring in your parties and products">
        Upload the Excel sheets you already use, or sync from Tally. We map the columns; you check them once.
      </StepHeading>

      <Segmented
        label="What are you importing?"
        items={KINDS}
        value={kind}
        onChange={(k) => {
          setKind(k);
          setProposal(null);
          setChoices({});
          setErrors([]);
          setResult(null);
        }}
        className="self-start"
      />

      <div className="flex flex-wrap gap-3">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn(
            "flex min-w-0 flex-[1_1_280px] items-center gap-3 rounded-card border-[1.5px] border-dashed p-[18px]",
            dragging ? "border-action bg-action-tint" : "border-ink-6 bg-sunken",
          )}
        >
          <IconUpload size={22} className="shrink-0 text-action" />
          <span className="min-w-0 flex-1">
            {upload.isPending ? (
              <span className="ai-shimmer font-medium">Reading {upload.variables?.file.name}…</span>
            ) : proposal || result ? (
              <>
                <span className="block truncate font-medium">{proposal?.file_name ?? "Import complete"}</span>
                <span className="block text-[12.5px] text-ink-4">
                  {proposal ? `${formatNumber(proposal.row_count)} rows · uploaded` : `${formatNumber(result!.imported)} ${result!.kind} imported`}
                </span>
              </>
            ) : (
              <>
                <label htmlFor={inputId} className="block cursor-pointer font-medium text-ink">
                  Upload a CSV or Excel file
                </label>
                <span className="block text-[12.5px] text-ink-4">Drop it here, or choose a file · .csv, .xlsx</span>
              </>
            )}
          </span>
          <input
            ref={fileRef}
            id={inputId}
            type="file"
            accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            className="sr-only"
            onChange={(e) => {
              startUpload(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <Button variant="secondary" size="sm" className="shrink-0 max-md:h-11" disabled={upload.isPending} onClick={() => fileRef.current?.click()}>
            {proposal || result ? "Replace file" : "Choose file"}
          </Button>
        </div>
        <TallyCard />
      </div>

      {result && (
        <div role="status" className="flex items-start gap-2.5 rounded-card border border-ok-line bg-ok-tint px-3.5 py-3 text-[13.5px] text-ok-ink">
          <IconCheck size={16} className="mt-0.5 shrink-0" />
          <span>
            <strong className="font-semibold">
              Imported {formatNumber(result.imported)} {result.kind}.
            </strong>{" "}
            {result.skipped_duplicates > 0 && `${result.skipped_duplicates} duplicates were skipped. `}
            Upload another file, or continue.
          </span>
        </div>
      )}

      {proposal && summary && (
        <>
          <div className="rounded-card bg-ai-full p-px">
            <div className="flex items-start gap-2.5 rounded-[11px] bg-white px-3.5 py-3 text-[13.5px]">
              <AiMark size={18} className="mt-px" />
              <span>
                <strong className="font-semibold">{summary.headline}</strong> <span className="text-ink-3">{summary.detail}</span>
              </span>
            </div>
          </div>

          <MappingTable proposal={proposal} choices={choices} onChoose={(col, v) => setChoices((c) => ({ ...c, [col]: v === SKIP ? null : v }))} />

          {errors.length > 0 && (
            <ul role="alert" className="m-0 flex list-none flex-col gap-1 rounded-card border border-block-line bg-block-tint px-3.5 py-2.5 text-[13px] text-block-ink">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="ghost" className="max-md:h-11" onClick={() => { setProposal(null); setChoices({}); setErrors([]); }}>
              Cancel import
            </Button>
            <Button variant="primary" size="lg" className="max-md:h-11" disabled={confirm.isPending} onClick={() => void onConfirm()}>
              {confirm.isPending ? "Importing…" : `Confirm mapping & import ${formatNumber(Math.max(0, proposal.row_count - proposal.duplicates))} rows`}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

function MappingTable({ proposal, choices, onChoose }: { proposal: ImportProposal; choices: Choices; onChoose: (column: string, value: string) => void }) {
  const label = (k: string) => proposal.targets.find((t) => t.key === k)?.label ?? k;
  const grid = "grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-2 md:grid-cols-[minmax(0,1.2fr)_24px_minmax(0,1.2fr)_110px] md:items-center";

  return (
    <div className="overflow-hidden rounded-card border border-hairline">
      <div className={cn(grid, "bg-subtle px-3.5 py-[9px] text-[12px] text-ink-4 max-md:hidden")}>
        <span>Your column</span>
        <span />
        <span>Maps to</span>
        <span className="text-right">Confidence</span>
      </div>
      <ul className="m-0 list-none p-0">
        {proposal.columns.map((c, i) => {
          const value = selectValue(c, choices);
          const chosen = c.column in choices;
          const needs = c.status === "needs_choice" && !chosen;
          const unmapped = c.status === "unmapped" && !chosen;
          const selectId = `map-${proposal.id}-${i}`;
          const suggested = c.options.length ? c.options : [];
          const rest = proposal.targets.filter((t) => !suggested.includes(t.key));
          return (
            <li key={c.column} className={cn(grid, "border-t border-canvas px-3.5 py-2.5 text-[13px]", needs ? "bg-[#fffbf2]" : "hover:bg-subtle")}>
              <span className="min-w-0">
                <span className="mono block truncate">{c.column}</span>
                {c.sample && <span className="block truncate text-[11.5px] text-ink-4">e.g. {c.sample}</span>}
              </span>
              <span aria-hidden="true" className="text-ink-5 max-md:hidden">
                →
              </span>
              <span className="col-span-2 min-w-0 max-md:order-3 md:col-span-1">
                <label htmlFor={selectId} className="sr-only">
                  {c.column} maps to
                </label>
                <select
                  id={selectId}
                  value={value}
                  onChange={(e) => onChoose(c.column, e.target.value)}
                  aria-invalid={needs ? true : undefined}
                  className={cn(
                    "h-11 w-full min-w-0 rounded-control border bg-white px-2 text-[13px] md:h-8",
                    needs ? "border-warn font-semibold text-warn-ink" : "border-control text-ink",
                  )}
                >
                  {value === "" && <option value="">Needs your choice…</option>}
                  {suggested.length > 0 && (
                    <optgroup label="Suggested by AI">
                      {suggested.map((k) => (
                        <option key={k} value={k}>
                          {label(k)}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {rest.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label}
                    </option>
                  ))}
                  <option value={SKIP}>Don’t import</option>
                </select>
              </span>
              <span
                className={cn(
                  "mono self-center text-right text-[12px]",
                  needs || unmapped ? "font-semibold text-warn-ink" : chosen ? "text-ink-4" : c.confidence >= 0.95 ? "text-ok-ink" : "text-ink-3",
                )}
              >
                {chosen ? "Set by you" : needs ? "Pick one" : unmapped ? "No match" : `${Math.round(c.confidence * 100)}%`}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function TallyCard() {
  const conns = useConnections();
  const connect = useConnect();
  const toast = useToast();
  const tally = conns.data?.find((c) => c.provider === "tally");
  const on = tally?.status === "connected";

  return (
    <div className="flex min-w-0 flex-[1_1_280px] items-center justify-between gap-3 rounded-card border border-hairline p-[18px]">
      <span className="min-w-0">
        <span className="block font-medium">Tally Prime</span>
        <span className="block text-[12.5px] text-ink-4">{on ? tally?.account : "Install the local connector to sync ledgers"}</span>
      </span>
      {on ? (
        <span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-semibold text-ok-ink">
          <IconCheck size={13} /> Connected
        </span>
      ) : (
        <Button
          variant="secondary"
          size="sm"
          className="shrink-0 max-md:h-11"
          disabled={connect.isPending}
          onClick={() =>
            connect.mutate("tally", {
              onSuccess: () => toast("Tally connector set up · ledgers will sync tonight"),
              onError: (e) => toast(errorMessage(e), { tone: "block" }),
            })
          }
        >
          {connect.isPending ? "Setting up…" : "Get connector"}
        </Button>
      )}
    </div>
  );
}
