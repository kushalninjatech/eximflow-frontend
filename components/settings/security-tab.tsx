"use client";

import { useState } from "react";
import { errorMessage } from "@/lib/api/core";
import { useMe, useRequestExport, useTenant, useUpdateTenant, type ExportKind, type ExportRequest } from "@/lib/api/settings";
import { formatTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/combobox";
import { Card, ErrorState, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { SectionHead } from "./form";

const TIMEOUTS = [1, 4, 8, 12, 24];
const TIMEOUT_OPTIONS = TIMEOUTS.map((h) => ({ value: String(h), label: `${h} ${h === 1 ? "hour" : "hours"}` }));

const EXPORTS: { key: ExportKind; label: string; detail: string }[] = [
  { key: "everything", label: "Everything", detail: "Shipments, documents, parties, messages and the audit log" },
  { key: "shipments", label: "Shipments", detail: "Shipment records and milestones as CSV" },
  { key: "documents", label: "Documents", detail: "Every generated and received document as PDF" },
  { key: "audit", label: "Audit log", detail: "Every action with who approved it, as CSV" },
];

export function SecurityTab() {
  const tenant = useTenant();
  const update = useUpdateTenant();
  const toast = useToast();
  const s = tenant.data?.security;

  const rows = s
    ? [
        { t: "Data region", d: "Where your documents and records are stored.", v: s.data_region, tone: "neutral" as const },
        { t: "Two-step sign-in", d: "Required for everyone who can approve outbound actions.", v: s.two_step === "required" ? "On" : "Optional", tone: s.two_step === "required" ? ("ok" as const) : ("neutral" as const) },
        { t: "Single sign-on (SAML)", d: "Google Workspace or Microsoft Entra.", v: s.sso === "on" ? "On" : s.sso === "planned" ? "Planned" : "Off", tone: "info" as const },
        { t: "Model training", d: "Your data is not used to train shared models.", v: "Never", tone: "ok" as const },
      ]
    : [];

  return (
    <div className="flex flex-col gap-7">
      <section className="flex flex-col gap-3.5">
        <SectionHead title="Security & data" />
        {tenant.isError ? (
          <ErrorState error={tenant.error} onRetry={() => tenant.refetch()} />
        ) : !s ? (
          <Skeleton className="h-64" />
        ) : (
          <ul className="m-0 list-none overflow-hidden rounded-card border border-hairline p-0">
            {rows.map((r) => (
              <li key={r.t} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-canvas px-4 py-3.5 first:border-t-0">
                <span className="min-w-0 flex-[1_1_300px]">
                  <span className="block font-medium">{r.t}</span>
                  <span className="mt-0.5 block text-[12.5px] text-ink-4">{r.d}</span>
                </span>
                <span className={cn("text-[12.5px] font-medium", r.tone === "ok" ? "text-ok-ink" : r.tone === "info" ? "text-[#0b6577]" : "text-ink-2")}>{r.v}</span>
              </li>
            ))}
            <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-canvas px-4 py-3.5">
              <span className="min-w-0 flex-[1_1_300px]">
                <label htmlFor="session-timeout" className="block font-medium">
                  Session timeout
                </label>
                <span className="mt-0.5 block text-[12.5px] text-ink-4">Sign out after inactivity.</span>
              </span>
              <fieldset disabled={update.isPending} className="m-0 w-[140px] min-w-0 border-0 p-0">
                <Select
                  id="session-timeout"
                  value={String(s.session_timeout_hours)}
                  onChange={(v) => {
                    if (Number(v) === s.session_timeout_hours) return;
                    update.mutate(
                      { security: { session_timeout_hours: Number(v) } },
                      {
                        onSuccess: () => toast(`Session timeout set to ${v} hours`),
                        onError: (err) => toast(errorMessage(err), { tone: "block" }),
                      },
                    );
                  }}
                  options={TIMEOUT_OPTIONS}
                  className="font-medium disabled:cursor-not-allowed disabled:bg-subtle disabled:text-ink-4 md:h-8"
                />
              </fieldset>
            </li>
          </ul>
        )}
      </section>
      <DataExport />
    </div>
  );
}

function DataExport() {
  const [kind, setKind] = useState<ExportKind>("everything");
  const [last, setLast] = useState<ExportRequest | null>(null);
  const exp = useRequestExport();
  const me = useMe();
  const toast = useToast();

  return (
    <section className="flex flex-col gap-3.5">
      <SectionHead title="Export your data" description="A copy of your workspace, any time. We prepare it in the background and email a download link." />
      <Card className="flex flex-col gap-4 p-4 md:p-5">
        <fieldset className="m-0 grid grid-cols-[repeat(auto-fit,minmax(min(100%,220px),1fr))] gap-2.5 border-0 p-0">
          <legend className="mb-2 text-[13px] text-ink-3">What to export</legend>
          {EXPORTS.map((x) => {
            const on = kind === x.key;
            return (
              <label key={x.key} className={cn("press flex cursor-pointer items-start gap-2.5 rounded-[10px] border p-3", on ? "border-action bg-[#f1f8fd]" : "border-hairline hover:bg-subtle")}>
                <input type="radio" name="export-kind" value={x.key} checked={on} onChange={() => setKind(x.key)} className="mt-0.5 accent-action" />
                <span>
                  <span className="block text-[13.5px] font-medium">{x.label}</span>
                  <span className="block text-[12.5px] text-ink-4">{x.detail}</span>
                </span>
              </label>
            );
          })}
        </fieldset>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="m-0 text-[12.5px] text-ink-4" aria-live="polite">
            {last
              ? `Requested at ${formatTime(last.requested_at)}. The link goes to ${last.email} and works for 7 days.`
              : `The link goes to ${me.data?.email ?? "your email"}.`}
          </p>
          <Button
            variant="primary"
            size="lg"
            className="max-md:h-11"
            disabled={exp.isPending}
            onClick={() =>
              exp.mutate(kind, {
                onSuccess: (r) => {
                  setLast(r);
                  toast("Export requested — we'll email a link");
                },
                onError: (e) => toast(errorMessage(e), { tone: "block" }),
              })
            }
          >
            {exp.isPending ? "Requesting…" : "Request export"}
          </Button>
        </div>
      </Card>
    </section>
  );
}
