"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { ApiError } from "@/lib/api/core/errors";
import { useShipment, useShipmentAction, type ActionResult, type CheckResult, type ShipmentDetail } from "@/lib/api/shipments/legacy";
import { formatDate, formatTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { toneSoft } from "@/lib/tone";
import { PageBody, PageHeader } from "@/components/shell/panel";
import { Button, ButtonLink } from "@/components/ui/button";
import { IconShip } from "@/components/ui/icons";
import { AiLabel, AiMark, EmptyState, ErrorState, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { Popover } from "./bits";
import { ApprovalsCard, AskCard, CutoffsCard, DetailsCard, DocumentsCard } from "./file-side";
import { PlanCard } from "./file-plan";

const PERSON_BG = ["bg-action-tint", "bg-ok-tint", "bg-warn-tint", "bg-canvas", "bg-[#f3e8ff]"];

function Actions({ file }: { file: ShipmentDetail }) {
  const router = useRouter();
  const toast = useToast();
  const share = useShipmentAction(file.id, "share");
  const pack = useShipmentAction(file.id, "docpack");
  const check = useShipmentAction(file.id, "check");
  const [more, setMore] = useState(false);
  const closeMore = useCallback(() => setMore(false), []);

  const runApproval = (m: typeof share) => {
    setMore(false);
    m.mutate(undefined, {
      onSuccess: (r) => {
        const res = r as ActionResult;
        toast(res.message, res.approval_id ? { action: { label: "Review", onClick: () => router.push(`/approvals?id=${res.approval_id}`) } } : undefined);
      },
      onError: () => toast("Couldn’t do that. Try again.", { tone: "block" }),
    });
  };
  const runCheck = () =>
    check.mutate(undefined, {
      onSuccess: (r) => {
        const res = r as CheckResult;
        toast(res.mismatches ? `Cross-check found ${res.mismatches} mismatches` : `Cross-check done · ${res.documents} documents agree`, { tone: res.mismatches ? "block" : "ok" });
      },
      onError: () => toast("Cross-check didn’t run. Try again.", { tone: "block" }),
    });

  return (
    <>
      <Button onClick={() => runApproval(share)} disabled={share.isPending} className="max-md:hidden">
        {share.isPending ? "Drafting…" : "Share with buyer"}
      </Button>
      <Button onClick={() => runApproval(pack)} disabled={pack.isPending} className="max-md:hidden">
        {pack.isPending ? "Generating…" : "Generate doc pack"}
      </Button>
      <div className="relative md:hidden">
        <Button data-popover-trigger aria-expanded={more} onClick={() => setMore((m) => !m)} className="h-11">
          More
        </Button>
        <Popover open={more} onClose={closeMore} label="More actions" className="right-0 top-12 w-[220px] gap-1 p-1.5">
          <button type="button" onClick={() => runApproval(share)} className="h-11 rounded-md px-3 text-left text-[13.5px] hover:bg-canvas">
            Share with buyer
          </button>
          <button type="button" onClick={() => runApproval(pack)} className="h-11 rounded-md px-3 text-left text-[13.5px] hover:bg-canvas">
            Generate doc pack
          </button>
        </Popover>
      </div>
      <Button variant="primary" onClick={runCheck} disabled={check.isPending} aria-busy={check.isPending} className="max-md:h-11">
        {check.isPending ? "Checking…" : "Run cross-check"}
      </Button>
    </>
  );
}

function RouteCard({ file }: { file: ShipmentDetail }) {
  const t = 0.04 + Math.min(1, Math.max(0, file.progress)) * 0.92;
  // quadratic from the arc path M4 40 Q300 -8 596 40, in a 600 × 56 box
  const y = (1 - t) ** 2 * 40 + 2 * (1 - t) * t * -8 + t ** 2 * 40;
  const moving = file.stage === "at_sea";
  const voyage = file.voyage ? `${file.voyage.carrier} · ${file.voyage.vessel} · ${file.voyage.transit_days} days` : file.carrier ? `${file.carrier} · booking pending` : "Not booked yet";
  const PHASE: Record<ShipmentDetail["phases"][number]["tone"], string> = { action: "bg-action", warn: "bg-warn", ok: "bg-ok", idle: "bg-hairline" };
  return (
    <section aria-label="Route" className="animate-up rounded-card border border-hairline bg-[radial-gradient(ellipse_at_50%_120%,var(--color-action-tint)_0%,var(--color-panel)_60%)] px-4 py-5 [animation-delay:0.1s] md:px-6">
      <div className="flex items-center justify-between gap-4">
        <div className="shrink-0">
          <div className="mono text-[20px] font-medium">{file.pol}</div>
          <div className="text-[12.5px] text-ink-4">{file.pol_name}</div>
          <div className="mono mt-1.5 text-[12.5px]" suppressHydrationWarning>
            ETD {formatDate(file.etd, { day: "2-digit", month: "short" })}
          </div>
        </div>
        <div className="relative h-14 min-w-[90px] flex-1" role="img" aria-label={`${voyage}. ${Math.round(file.progress * 100)}% of voyage.`}>
          <svg width="100%" height="56" preserveAspectRatio="none" viewBox="0 0 600 56" aria-hidden="true" className="absolute inset-0">
            <path d="M4 40 Q300 -8 596 40" fill="none" stroke="#dadDFB" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            <path d="M4 40 Q300 -8 596 40" fill="none" stroke="#1673c8" strokeWidth="2" strokeDasharray="6 6" vectorEffect="non-scaling-stroke">
              {moving && <animate attributeName="stroke-dashoffset" from="0" to="-24" dur="1.2s" repeatCount="indefinite" />}
            </path>
          </svg>
          <span className="absolute -ml-[15px]" style={{ left: `${(t * 100).toFixed(1)}%`, top: `${((y / 56) * 100).toFixed(1)}%` }}>
            <span className={cn("flex size-[30px] items-center justify-center rounded-full bg-ink text-white shadow-[0_6px_16px_-4px_rgb(24_24_27/0.4)]", moving ? "animate-sail" : "-translate-y-1/2")}>
              <IconShip size={15} strokeWidth={2} />
            </span>
          </span>
          <span className="absolute left-1/2 top-0 -translate-x-1/2 whitespace-nowrap rounded-[10px] bg-white px-2 text-[12px] text-ink-4 max-md:hidden">{voyage}</span>
        </div>
        <div className="shrink-0 text-right">
          <div className="mono text-[20px] font-medium">{file.pod}</div>
          <div className="text-[12.5px] text-ink-4">{file.pod_name}</div>
          <div className="mono mt-1.5 text-[12.5px]" suppressHydrationWarning>
            ETA {formatDate(file.eta, { day: "2-digit", month: "short" })}
          </div>
        </div>
      </div>
      <div className="mt-[18px] grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {file.phases.map((p) => (
          <div key={p.name}>
            <div className="h-1 overflow-hidden rounded bg-hairline">
              <div className={cn("h-1", PHASE[p.tone])} style={{ width: `${Math.round(p.pct * 100)}%` }} />
            </div>
            <div className="mt-1.5 flex justify-between gap-1.5 text-[12.5px] max-md:flex-col max-md:gap-0">
              <span className="font-medium">{p.name}</span>
              <span className="text-ink-4">{p.status}</span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function CheckBanner({ file }: { file: ShipmentDetail }) {
  const r = file.last_check;
  if (!r) return null;
  return (
    <div role="status" className={cn("flex animate-up flex-wrap items-center gap-x-4 gap-y-2 rounded-card border px-4 py-3", r.mismatches ? "border-block-line bg-block-tint" : "border-ok-line bg-ok-tint")}>
      <AiLabel>Document check</AiLabel>
      <span className="min-w-0 flex-1 text-[13px]">
        <strong className={cn("font-semibold", r.mismatches ? "text-block-ink" : "text-ok-ink")}>{r.mismatches ? `${r.mismatches} mismatches.` : "No mismatches."}</strong> <span className="text-ink-2">{r.summary}</span>
      </span>
      <span className="mono text-[12px] text-ink-4" suppressHydrationWarning>
        {r.documents} documents · {formatTime(r.at)}
      </span>
      {r.document_id && (
        <ButtonLink href={`/documents/${r.document_id}`} size="sm" variant="secondary">
          Open BL draft
        </ButtonLink>
      )}
    </div>
  );
}

function FileBody({ file }: { file: ShipmentDetail }) {
  return (
    <PageBody className="gap-5">
      <div className="flex animate-up flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="mono m-0 text-[26px] font-medium tracking-[-0.02em]">{file.ref}</h1>
            {file.pills.map((p) => (
              <span key={p.label} className={cn("rounded-[20px] px-[9px] py-[3px] text-[12px] font-medium", toneSoft[p.tone])}>
                {p.label}
              </span>
            ))}
          </div>
          <div className="text-ink-3">{file.headline}</div>
        </div>
        <div className="flex items-center">
          <span className="flex pl-1.5">
            {file.people.map((p, i) => (
              <span key={p.name} title={`${p.name} · ${p.role}`} className={cn("-ml-1.5 flex size-7 items-center justify-center rounded-full border-2 border-white text-[10.5px] font-semibold text-ink-2", PERSON_BG[i % PERSON_BG.length])}>
                <span aria-hidden="true">{p.initials}</span>
                <span className="sr-only">
                  {p.name}, {p.role}
                </span>
              </span>
            ))}
          </span>
          <span className="ml-2 text-[12.5px] text-ink-4">{file.people_note}</span>
        </div>
      </div>

      <div className="animate-up rounded-card bg-ai-full p-px [animation-delay:0.05s]">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-[11px] bg-white px-4 py-3">
          <div className="flex min-w-0 flex-[1_1_400px] items-start gap-3">
            <AiMark size={20} className="mt-px rounded-md" />
            <p className="m-0 text-[14px]">
              <strong className="font-semibold">{file.ai_summary.headline}</strong> <span className="text-ink-3">{file.ai_summary.text}</span>
            </p>
          </div>
          {file.ai_summary.action && (
            <ButtonLink href={file.ai_summary.action.href} variant="primary" size="sm" className="h-[30px] px-3 text-[13px] max-md:h-11">
              {file.ai_summary.action.label}
            </ButtonLink>
          )}
        </div>
      </div>

      <CheckBanner file={file} />
      <RouteCard file={file} />

      <div className="flex flex-wrap items-start gap-5">
        <PlanCard file={file} />
        <div className="flex min-w-0 flex-[2_1_360px] flex-col gap-5">
          <DocumentsCard file={file} />
          <CutoffsCard file={file} />
          <ApprovalsCard file={file} />
          <DetailsCard file={file} />
          <AskCard file={file} />
        </div>
      </div>
    </PageBody>
  );
}

export function ShipmentFileScreen({ id }: { id: string }) {
  const q = useShipment(id);
  const notFound = q.error instanceof ApiError && q.error.status === 404;
  return (
    <>
      <PageHeader title={q.data ? undefined : id} crumbs={[{ label: "Shipments", href: "/shipments" }, { label: id, mono: true }]} actions={q.data && <Actions file={q.data} />} />
      {q.data ? (
        <FileBody file={q.data} />
      ) : notFound ? (
        <PageBody>
          <EmptyState title={`No shipment ${id}`}>
            It may have been closed or the link is wrong.{" "}
            <Link href="/shipments" className="font-medium">
              See all shipments
            </Link>
          </EmptyState>
        </PageBody>
      ) : q.isError ? (
        <PageBody>
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        </PageBody>
      ) : (
        <PageBody className="gap-5">
          <Skeleton className="h-14 w-80" />
          <Skeleton className="h-16 rounded-card" />
          <Skeleton className="h-40 rounded-card" />
          <div className="flex flex-wrap gap-5">
            <Skeleton className="h-[420px] flex-[3_1_520px] rounded-card" />
            <Skeleton className="h-[420px] flex-[2_1_360px] rounded-card" />
          </div>
        </PageBody>
      )}
    </>
  );
}
