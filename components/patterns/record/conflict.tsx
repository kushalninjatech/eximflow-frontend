"use client";

// W-05 Changed by someone else — on a 412, compare their version with your edit field by field
// (DiffView), choose "Keep mine" or "Take theirs" per field, then save against their version.
import { useCallback, useState, type ReactNode } from "react";
import { etagOf } from "@/lib/api/core/etag";
import { isConflictError, errorMessage } from "@/lib/api/core/errors";
import { cn } from "@/lib/cn";
import { Dialog } from "@/components/ui/overlay";
import { useToast } from "@/components/ui/toast";
import { displayValue } from "../_adapters/display";
import { usePatternsT } from "../i18n";

export interface ConflictField {
  key: string;
  label: string;
  /** Read the field from a record (default: record[key]). */
  get?: (record: unknown) => unknown;
  /** Show a value (default: plain text, "Not stated" for blanks). */
  format?: (value: unknown) => ReactNode;
}

type Choice = "mine" | "theirs";

export interface ConflictState<R> {
  base: R;
  theirs: R;
  mine: Partial<R>;
  /** Fields both of you changed, differently. */
  clashes: string[];
  /** Fields only they changed (kept). */
  theirOnly: string[];
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export function analyseConflict<R extends object>(base: R, theirs: R, mine: Partial<R>, fields: ConflictField[]): ConflictState<R> {
  const get = (f: ConflictField, r: unknown) => (f.get ? f.get(r) : (r as Record<string, unknown>)[f.key]);
  const clashes: string[] = [];
  const theirOnly: string[] = [];
  for (const f of fields) {
    const inMine = f.key in (mine as object);
    const theyChanged = !same(get(f, base), get(f, theirs));
    if (inMine && theyChanged && !same((mine as Record<string, unknown>)[f.key], get(f, theirs))) clashes.push(f.key);
    else if (!inMine && theyChanged) theirOnly.push(f.key);
  }
  return { base, theirs, mine, clashes, theirOnly };
}

/** The patch to send after choosing: your values for "mine" fields plus your non-clashing edits. */
export function resolvePatch<R extends object>(state: ConflictState<R>, choices: Record<string, Choice>): Partial<R> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(state.mine)) {
    if (state.clashes.includes(k) && choices[k] === "theirs") continue;
    out[k] = v;
  }
  return out as Partial<R>;
}

export function ConflictDialog<R extends object>({
  state,
  fields,
  noun,
  author,
  onResolve,
  onCancel,
  busy,
}: {
  state: ConflictState<R>;
  fields: ConflictField[];
  noun: string;
  /** Who saved their version ("Arjun Mehta"), when the API says. */
  author?: string | null;
  onResolve: (patch: Partial<R>) => void;
  onCancel: () => void;
  busy?: boolean;
}) {
  const t = usePatternsT();
  const [choices, setChoices] = useState<Record<string, Choice>>(() => Object.fromEntries(state.clashes.map((k) => [k, "mine" as Choice])));
  const notStated = t("common.notStated");
  const fmt = (f: ConflictField, v: unknown) => (f.format ? f.format(v) : <span className="break-words">{displayValue(v, notStated)}</span>);
  const get = (f: ConflictField, r: unknown) => (f.get ? f.get(r) : (r as Record<string, unknown>)[f.key]);
  const byKey = (k: string) => fields.find((f) => f.key === k)!;
  const setAll = (c: Choice) => setChoices(Object.fromEntries(state.clashes.map((k) => [k, c])));
  const mineCount = Object.values(choices).filter((c) => c === "mine").length;

  return (
    <Dialog open onClose={onCancel} title={t("conflict.title", { noun })} className="w-[min(720px,calc(100vw-24px))]">
      <div className="flex max-h-[calc(var(--dvh)*0.8)] flex-col">
        <div className="flex flex-col gap-4 overflow-auto p-5">
          <p className="m-0 text-[13.5px] leading-5 text-ink-2">{author ? t("conflict.bodyBy", { author, noun }) : t("conflict.body", { noun })}</p>

          {state.clashes.length > 0 && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="m-0 text-[13px] font-semibold">{t("conflict.clashes", { count: state.clashes.length })}</h3>
                <span className="flex gap-1">
                  <button type="button" onClick={() => setAll("mine")} className="h-7 rounded-control px-2 text-[12px] text-ink-3 hover:bg-hover max-md:h-11 pointer-coarse:h-11">
                    {t("conflict.allMine")}
                  </button>
                  <button type="button" onClick={() => setAll("theirs")} className="h-7 rounded-control px-2 text-[12px] text-ink-3 hover:bg-hover max-md:h-11 pointer-coarse:h-11">
                    {t("conflict.allTheirs")}
                  </button>
                </span>
              </div>
              <div className="overflow-hidden rounded-card border border-line">
                <div className="grid grid-cols-[minmax(110px,0.8fr)_1fr_1fr] border-b border-line bg-subtle text-[11.5px] font-medium uppercase tracking-[0.05em] text-ink-4 max-md:hidden">
                  <span className="px-3 py-2">{t("conflict.field")}</span>
                  <span className="px-3 py-2">{author ? t("conflict.theirsBy", { author }) : t("conflict.theirs")}</span>
                  <span className="px-3 py-2">{t("conflict.mine")}</span>
                </div>
                {state.clashes.map((k) => {
                  const f = byKey(k);
                  const pick = choices[k];
                  return (
                    <fieldset key={k} className="m-0 grid border-0 border-b border-line-soft p-0 last:border-b-0 md:grid-cols-[minmax(110px,0.8fr)_1fr_1fr]">
                      <legend className="sr-only">{f.label}</legend>
                      <div className="flex flex-col gap-0.5 px-3 py-2.5 text-[13px]">
                        <span className="font-medium">{f.label}</span>
                        <span className="text-[12px] text-ink-4">
                          {t("conflict.was")} <span className="line-through decoration-ink-5">{displayValue(get(f, state.base), notStated)}</span>
                        </span>
                      </div>
                      {(["theirs", "mine"] as const).map((c) => (
                        <label
                          key={c}
                          className={cn(
                            "flex cursor-pointer items-start gap-2.5 border-line-soft px-3 py-2.5 text-[13px] transition-colors md:border-s",
                            pick === c ? "bg-action-tint" : "hover:bg-subtle",
                          )}
                        >
                          <input type="radio" name={`conflict-${k}`} checked={pick === c} onChange={() => setChoices((p) => ({ ...p, [k]: c }))} className="mt-0.5 accent-action" />
                          <span className="flex min-w-0 flex-col gap-0.5">
                            <span className="text-[11.5px] font-medium text-ink-4">{c === "theirs" ? t("conflict.takeTheirs") : t("conflict.keepMine")}</span>
                            <span className="font-medium text-ink">{fmt(f, c === "theirs" ? get(f, state.theirs) : (state.mine as Record<string, unknown>)[k])}</span>
                          </span>
                        </label>
                      ))}
                    </fieldset>
                  );
                })}
              </div>
            </div>
          )}

          {state.theirOnly.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="m-0 text-[13px] font-semibold">{t("conflict.theirOther", { count: state.theirOnly.length })}</h3>
              <ul className="m-0 flex list-none flex-col gap-1.5 rounded-card border border-line-soft bg-subtle p-3 text-[13px]">
                {state.theirOnly.map((k) => {
                  const f = byKey(k);
                  return (
                    <li key={k} className="grid grid-cols-[minmax(110px,auto)_1fr] gap-3">
                      <span className="text-ink-4">{f.label}</span>
                      <span className="flex flex-wrap items-baseline gap-1.5">
                        <del className="text-ink-4 decoration-ink-5">{displayValue(get(f, state.base), notStated)}</del>
                        <span aria-hidden="true" className="text-ink-4">
                          →
                        </span>
                        <ins className="font-medium no-underline">{fmt(f, get(f, state.theirs))}</ins>
                      </span>
                    </li>
                  );
                })}
              </ul>
              <p className="m-0 text-[12px] text-ink-4">{t("conflict.theirOtherKept")}</p>
            </div>
          )}
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-line-soft px-5 py-3 sm:flex-row sm:items-center sm:justify-end">
          <button type="button" onClick={onCancel} className="h-9 rounded-control px-3 text-[13px] text-ink-3 hover:bg-hover max-md:h-11 pointer-coarse:h-11">
            {t("conflict.discardMine")}
          </button>
          <button type="button" disabled={busy} onClick={() => onResolve(resolvePatch(state, choices))} className="h-9 rounded-control bg-ink px-3.5 text-[13px] font-medium text-on-ink disabled:opacity-50 max-md:h-11 pointer-coarse:h-11">
            {busy ? t("common.saving") : mineCount === 0 && state.clashes.length > 0 ? t("conflict.useTheirs") : t("conflict.saveMerged")}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

export interface RecordWriteOptions<R extends { version: number }> {
  /** The record as you loaded it (its version is sent as If-Match). */
  record: R | undefined;
  /** Persist a patch against a version. Must reject with ConflictError (412) when stale. */
  save: (patch: Partial<R>, ifMatch: string) => Promise<R>;
  /** Fetch the latest version (after a 412). */
  reload: () => Promise<R>;
  fields: ConflictField[];
  noun: string;
  /** Who saved last, from the record ("updated_by_name"). */
  authorOf?: (r: R) => string | null | undefined;
  onSaved?: (r: R) => void;
}

/**
 * Every write to a versioned record: sends If-Match, and on 412 opens the conflict dialog (W-05).
 *   const write = useRecordWrite({ record, save, reload, fields, noun: "order" });
 *   await write.save({ incoterm: "CIF" });      {write.dialog}
 */
export function useRecordWrite<R extends { version: number }>(o: RecordWriteOptions<R>) {
  const t = usePatternsT();
  const toast = useToast();
  const [conflict, setConflict] = useState<{ state: ConflictState<R>; resolve: (r: R | null) => void } | null>(null);
  const [busy, setBusy] = useState(false);
  const { record, save: persist, reload, fields, noun, authorOf, onSaved } = o;

  const save = useCallback(
    async (patch: Partial<R>): Promise<R | null> => {
      if (!record) return null;
      try {
        const saved = await persist(patch, etagOf(record));
        onSaved?.(saved);
        return saved;
      } catch (err) {
        if (!isConflictError(err)) throw err;
        const theirs = await reload();
        const state = analyseConflict(record, theirs, patch, fields);
        // Nothing actually clashes: apply mine on top of theirs without asking.
        if (state.clashes.length === 0) {
          const saved = await persist(patch, etagOf(theirs));
          toast(t("conflict.mergedQuietly", { noun }));
          onSaved?.(saved);
          return saved;
        }
        return new Promise<R | null>((resolve) => setConflict({ state, resolve }));
      }
    },
    [record, persist, reload, fields, toast, t, noun, onSaved],
  );

  const dialog = conflict ? (
    <ConflictDialog
      state={conflict.state}
      fields={fields}
      noun={noun}
      busy={busy}
      author={authorOf?.(conflict.state.theirs)}
      onCancel={() => {
        conflict.resolve(null);
        setConflict(null);
        toast(t("conflict.keptTheirs", { noun }));
      }}
      onResolve={async (patch) => {
        if (Object.keys(patch).length === 0) {
          conflict.resolve(conflict.state.theirs);
          setConflict(null);
          return;
        }
        setBusy(true);
        try {
          const saved = await persist(patch, etagOf(conflict.state.theirs));
          onSaved?.(saved);
          conflict.resolve(saved);
          setConflict(null);
          toast(t("conflict.saved"));
        } catch (err) {
          toast(errorMessage(err), { tone: "block" });
        } finally {
          setBusy(false);
        }
      }}
    />
  ) : null;

  return { save, dialog, conflictOpen: !!conflict };
}
