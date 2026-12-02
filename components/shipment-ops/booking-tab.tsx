// SHP-03d Booking
"use client";

import { StatusText } from "@/components/patterns";
import { useState } from "react";
import { useToast } from "@/components/ui";
import { formatDate, formatRelative } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/cn";
import { useShipmentFacts, partyFromFacts, type ShipmentFacts } from "@/lib/api/shipment-ops/facts";
import { useStreamEvent } from "@/lib/api/stream";
import {
  bookingGuards,
  bookingHistory,
  bookingStatusTone,
  cutoffColumn,
  cutoffsAfterEtd,
  imoCheck,
  transitDays,
  useSetCutoff,
  useUpdateBooking,
  type Booking,
  type CutoffKind,
  type CutoffView,
} from "@/lib/api/bookings";
import { currentDocument, documentCode, formatAwbNumber, nextAction, statusStep, STATUS_ORDER, useTransportDocuments, type TransportDocument } from "@/lib/api/transport-documents";
import { PageBody } from "@/components/shell/panel";
import { useShortcut } from "@/components/shell/shortcuts";
import { usePaletteAction } from "@/components/shell/palette-actions";
import { Button, Countdown, DateTimeInput, DiffView, DropdownMenu, EmptyState, IconButton, PartyChip, Popover, RefChip, Tooltip } from "@/components/ui";
import { IconAlert, IconCheck, IconEdit, IconMore, IconRefresh, IconShip, IconVessel } from "@/components/ui/icons";
import { BookingDrawer, CancelBookingDialog, type BookingDrawerMode } from "./booking-drawer";
import { CutoffsDialog } from "./cutoffs-dialog";
import { RolloverDialog } from "./rollover-dialog";
import { TransportDocumentDrawer } from "./transport-document-drawer";
import { FactGrid, FactsGate, OpsCard, OpsTabHeader, Stepper, TabSkeleton, ZonedTime, cutoffLabel, useOpsErrorText, useOpsT, useOpsWrite, useOpsCanWrite, useOpsBarBottom, ClosedNotice } from "./shared";
import { useCutoffs } from "./use-cutoffs";

/** The page: header + tab content. */
export function BookingPage({ refId }: { refId: string }) {
  const t = useOpsT();
  const facts = useShipmentFacts(refId);
  return (
    <>
      <OpsTabHeader refId={refId} tab="booking" facts={facts.data} />
      <FactsGate query={facts} refId={refId} skeleton={<TabSkeleton label={t("booking.loading")} />}>
        {(f) => <BookingTab facts={f} />}
      </FactsGate>
    </>
  );
}

type Open = { kind: "booking"; mode: BookingDrawerMode } | { kind: "cutoffs" } | { kind: "rollover" } | { kind: "cancel" } | { kind: "td"; id: string | null } | null;

export function BookingTab({ facts }: { facts: ShipmentFacts }) {
  const t = useOpsT();
  const barBottom = useOpsBarBottom();
  const canWrite = useOpsCanWrite(facts);
  const { bookings, booking, views, next, dgOn } = useCutoffs(facts);
  const tds = useTransportDocuments(facts.id);
  const [open, setOpen] = useState<Open>(null);
  const [pulse, setPulse] = useState(0);
  const guards = booking ? bookingGuards(booking, facts.ops_state) : null;
  useStreamEvent("shipment.", (e) => {
    if (e.subject_id === facts.id) setPulse((n) => n + 1);
  });

  const primary = !canWrite
    ? null
    : !booking
      ? { label: t("booking.record"), run: () => setOpen({ kind: "booking", mode: "create" }), key: "b" }
      : guards?.canConfirm && booking.status !== "pending_amendment"
        ? { label: t("booking.confirm"), run: () => setOpen({ kind: "booking", mode: "confirm" }), key: "b" }
        : guards?.canRollOver
          ? { label: t("booking.rollOver"), run: () => setOpen({ kind: "rollover" }), key: "r" }
          : null;

  useShortcut(canWrite ? { id: "ops-booking-record", keys: "b", group: "records", label: t("shortcuts.booking"), run: () => setOpen({ kind: "booking", mode: booking && guards?.canConfirm ? "confirm" : "create" }) } : null);
  useShortcut(canWrite && booking && guards?.canRollOver ? { id: "ops-booking-roll", keys: "r", group: "records", label: t("shortcuts.rollOver"), run: () => setOpen({ kind: "rollover" }) } : null);
  useShortcut(canWrite && booking ? { id: "ops-booking-edit", keys: "e", group: "records", label: t("shortcuts.editBooking"), run: () => setOpen({ kind: "booking", mode: "edit" }) } : null);
  usePaletteAction(primary ? { id: "ops-booking-primary", label: `${primary.label} · ${facts.ref}`, icon: "ship", run: primary.run } : null);

  if (bookings.isPending) return <TabSkeleton label={t("booking.loading")} />;
  if (bookings.error)
    return (
      <PageBody>
        <OpsCard title={t("booking.current")}>
          <p className="m-0 text-ink-3">{t("booking.loadFailed")}</p>
          <Button className="mt-3" onClick={() => bookings.refetch()} icon={<IconRefresh size={14} />}>
            {t("actions.retry")}
          </Button>
        </OpsCard>
      </PageBody>
    );

  const history = bookingHistory(bookings.data ?? []);
  const td = currentDocument(tds.data ?? []);

  return (
    <PageBody className="pb-28 md:pb-10">
      <ClosedNotice facts={facts} />
      <div data-screen="SHP-03d" className="grid items-start gap-5 wide:grid-cols-[minmax(0,1fr)_minmax(340px,400px)]">
        <div className="flex min-w-0 flex-col gap-5">
          {booking ? (
            <BookingCard
              key={pulse}
              facts={facts}
              booking={booking}
              canWrite={canWrite}
              primary={primary}
              onEdit={() => setOpen({ kind: "booking", mode: "edit" })}
              onCancel={() => setOpen({ kind: "cancel" })}
            />
          ) : (
            <section className="rounded-card border border-hairline bg-panel shadow-raise">
              <EmptyState title={t("booking.emptyTitle")} drawing="ship" action={canWrite ? <Button variant="primary" onClick={() => setOpen({ kind: "booking", mode: "create" })}>{t("booking.record")}</Button> : undefined}>
                {t("booking.emptyBody")}
              </EmptyState>
            </section>
          )}
          {booking && <CutoffsPanel facts={facts} booking={booking} views={views} next={next} canWrite={canWrite && !!guards?.canEditCutoffs} dgOn={dgOn} onEditAll={() => setOpen({ kind: "cutoffs" })} />}
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <TransportDocumentCard facts={facts} doc={td} loading={tds.isPending} canWrite={canWrite} onOpen={(id) => setOpen({ kind: "td", id })} hasBooking={!!booking} />
          {booking && <RolloverHistory facts={facts} booking={booking} />}
          {history.length > 0 && <EarlierBookings facts={facts} bookings={history} />}
        </div>
      </div>

      {primary && (
        <div className={cn("fixed inset-x-0 z-30 border-t border-line bg-panel/90 px-4 py-3 backdrop-blur-xl md:hidden", barBottom)}>
          <Button variant="primary" className="h-11 w-full" onClick={primary.run}>
            {primary.label}
          </Button>
        </div>
      )}

      {open?.kind === "booking" && <BookingDrawer facts={facts} booking={open.mode === "create" ? null : booking} mode={open.mode} onClose={() => setOpen(null)} />}
      {open?.kind === "cutoffs" && booking && <CutoffsDialog facts={facts} booking={booking} dgOn={dgOn} onClose={() => setOpen(null)} />}
      {open?.kind === "rollover" && booking && <RolloverDialog facts={facts} booking={booking} onClose={() => setOpen(null)} />}
      {open?.kind === "cancel" && booking && <CancelBookingDialog facts={facts} booking={booking} onClose={() => setOpen(null)} />}
      {open?.kind === "td" && <TransportDocumentDrawer facts={facts} documentId={open.id} booking={booking} onClose={() => setOpen(null)} />}
    </PageBody>
  );
}

/* ------------------------------------------------------------------ current booking */

function BookingCard({ facts, booking: b, canWrite, primary, onEdit, onCancel }: { facts: ShipmentFacts; booking: Booking; canWrite: boolean; primary: { label: string; run: () => void; key: string } | null; onEdit: () => void; onCancel: () => void }) {
  const t = useOpsT();
  const toast = useToast();
  const errorText = useOpsErrorText();
  const write = useOpsWrite(facts);
  const guards = bookingGuards(b, facts.ops_state);
  const air = facts.mode === "air";
  const carrier = partyFromFacts(facts, b.carrier_id);
  const forwarder = partyFromFacts(facts, b.forwarder_id);
  const imo = b.vessel_imo ? imoCheck(b.vessel_imo) : null;
  const days = transitDays(b);
  const update = useUpdateBooking(facts.id);

  const menu = [
    { key: "edit", label: t("booking.edit"), icon: <IconEdit size={14} />, shortcut: "e", onSelect: onEdit },
    ...(guards.statuses.filter((s) => s !== "cancelled").length
      ? [
          {
            key: "status",
            label: t("booking.changeStatus"),
            items: guards.statuses
              .filter((s) => s !== "cancelled")
              .map((s) => ({
                key: s,
                label: t(`bookingStatus.${s}`),
                onSelect: () =>
                  write
                    .run((ifMatch) => update.mutateAsync({ bookingId: b.id, body: { status: s }, opts: { ifMatch } }))
                    .then((r) => r && toast(t("booking.statusChanged", { status: t(`bookingStatus.${s}`) }), { tone: "ok" }))
                    .catch((e) => toast(errorText(e), { tone: "block" })),
              })),
          },
        ]
      : []),
    ...(guards.canCancel ? [{ kind: "separator" as const, key: "sep" }, { key: "cancel", label: t("booking.cancel"), tone: "danger" as const, onSelect: onCancel }] : []),
  ];

  return (
    <section aria-labelledby="booking-current" className="min-w-0 animate-up overflow-hidden rounded-card border border-hairline bg-panel shadow-raise">
      <div className="flex items-start justify-between gap-3 border-b border-hairline px-4 py-3 md:items-center md:px-5">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
          <h2 id="booking-current" className="m-0 text-heading font-semibold">
            {t("booking.current")}
          </h2>
          <StatusText tone={bookingStatusTone(b.status)}>{t(`bookingStatus.${b.status}`)}</StatusText>
          {b.booking_number ? <RefChip value={b.booking_number} size="sm" label={t("booking.number")} /> : <span className="text-[12.5px] text-ink-4">{t("booking.noNumber")}</span>}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {primary && (
            <Button variant="primary" size="sm" onClick={primary.run} className="max-md:hidden" aria-keyshortcuts={primary.key.toUpperCase()}>
              {primary.label}
            </Button>
          )}
          {!guards.canRollOver && guards.rollOverBlocked === "already_sailed" && <span className="text-[12.5px] text-ink-4">{t("rollover.sailed")}</span>}
          {canWrite && <DropdownMenu label={t("booking.more")} trigger={<IconButton label={t("booking.more")} icon={<IconMore size={16} />} />} items={menu} />}
        </div>
      </div>

      <div className="flex flex-col gap-5 px-4 py-4 md:px-5 md:py-5">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-control bg-subtle text-ink-3 ring-1 ring-inset ring-hairline" aria-hidden="true">
              {air ? <IconShip size={18} /> : <IconVessel size={18} />}
            </span>
            <div className="min-w-0">
              <div className="text-[12px] text-ink-4">{air ? t("booking.flight") : t("booking.vesselVoyage")}</div>
              <div className="truncate text-title font-semibold" data-testid="vessel-voyage">
                {air ? b.voyage_no || t("booking.noFlight") : [b.vessel_name, b.voyage_no].filter(Boolean).join(" · ") || t("booking.noVessel")}
              </div>
              {!air && b.vessel_imo && (
                <div className="mono flex items-center gap-1.5 text-[12.5px] text-ink-4">
                  {t("booking.imo", { imo: b.vessel_imo })}
                  {imo && !imo.ok && (
                    <Tooltip content={t("booking.imoWarn")}>
                      <span tabIndex={0} className="inline-flex items-center text-warn-ink" aria-label={t("booking.imoWarn")}>
                        <IconAlert size={13} />
                      </span>
                    </Tooltip>
                  )}
                </div>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {carrier && <PartyChip name={carrier.name} country={carrier.country} role={t("booking.carrier")} size="sm" outside />}
            {forwarder && <PartyChip name={forwarder.name} country={forwarder.country} role={t("booking.forwarder")} size="sm" outside />}
          </div>
        </div>

        <div className="grid gap-3 rounded-control border border-hairline bg-subtle p-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center md:p-4">
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="mono text-[15px] font-medium">{facts.pol.code}</span>
              <span className="truncate text-[12.5px] text-ink-4">{facts.pol.name}</span>
            </div>
            <div className="mt-1 text-[12px] text-ink-4">{t("booking.etd")}</div>
            {b.etd ? <ZonedTime at={b.etd} zone={facts.pol.timezone} className="text-[13.5px]" /> : <span className="text-[13.5px] text-ink-4">{t("cutoff.notSet")}</span>}
          </div>
          <div className="flex items-center gap-2 text-[12px] text-ink-4 sm:min-w-[120px] sm:flex-col sm:gap-1.5">
            <span className="flex w-full items-center gap-1.5 max-sm:flex-1" aria-hidden="true">
              <span className="size-1.5 rounded-full border border-ink-5" />
              <span className="h-px flex-1 border-t border-dashed border-ink-5" />
              {air ? <IconShip size={13} className="text-ink-4 rtl:-scale-x-100" /> : <IconVessel size={13} className="text-ink-4" />}
              <span className="h-px flex-1 border-t border-dashed border-ink-5" />
              <span className="size-1.5 rounded-full bg-ink-4" />
            </span>
            {days !== null && <span className="whitespace-nowrap tabular-nums">{t("booking.transit", { days })}</span>}
          </div>
          <div className="min-w-0 sm:text-end">
            <div className="flex items-baseline gap-2 sm:justify-end">
              <span className="mono text-[15px] font-medium">{facts.pod.code}</span>
              <span className="truncate text-[12.5px] text-ink-4">{facts.pod.name}</span>
            </div>
            <div className="mt-1 text-[12px] text-ink-4">{t("booking.eta")}</div>
            {b.eta ? <ZonedTime at={b.eta} zone={facts.pod.timezone} className="text-[13.5px] sm:items-end" /> : <span className="text-[13.5px] text-ink-4">{t("cutoff.notSet")}</span>}
          </div>
        </div>

        <FactGrid
          items={[
            { key: "service", label: t("booking.service"), value: b.service_code, mono: true },
            { key: "contract", label: t("booking.contract"), value: b.service_contract_ref, mono: true },
            { key: "request", label: t("booking.requestRef"), value: b.booking_request_ref, mono: true },
            { key: "depot", label: t("booking.depot"), value: b.empty_pickup_depot, hidden: air },
            { key: "freeOrigin", label: t("booking.freeOrigin"), value: b.free_days_origin === null ? null : t("booking.days", { days: b.free_days_origin }), hidden: air },
            { key: "freeDest", label: t("booking.freeDestination"), value: b.free_days_destination === null ? null : t("booking.days", { days: b.free_days_destination }), hidden: air },
            { key: "confirmed", label: t("booking.confirmedAt"), value: b.confirmed_at ? formatDate(b.confirmed_at, { day: "numeric", month: "short", year: "numeric" }) : null },
          ]}
        />
      </div>
      {write.dialog}
    </section>
  );
}


/* ------------------------------------------------------------------ cut-offs */

function CutoffsPanel({ facts, booking, views, next, canWrite, dgOn, onEditAll }: { facts: ShipmentFacts; booking: Booking; views: CutoffView[]; next: CutoffView | null; canWrite: boolean; dgOn: boolean; onEditAll: () => void }) {
  const t = useOpsT();
  const air = facts.mode === "air";
  const after = new Set(cutoffsAfterEtd(booking));
  const missed = views.filter((v) => v.missed);
  const ordered = [...missed, ...views.filter((v) => !v.missed)];
  // VGM is a sea-container rule (SOLAS); air and LCL shipments don't need it unless the carrier set one.
  const vgmApplies = facts.mode === "sea" && facts.is_fcl;
  const unset = ["si", ...(vgmApplies ? ["vgm"] : []), "cy", "doc", ...(dgOn ? ["dg"] : [])].filter((k) => !views.some((v) => v.kind === k)) as CutoffKind[];
  return (
    <OpsCard
      id="cutoffs"
      title={t("cutoffs.title")}
      meta={next ? t("cutoffs.next", { kind: cutoffLabel(t, next.kind, air) }) : views.length && views.every((v) => v.done) ? t("cutoffs.allDone") : undefined}
      actions={canWrite && <Button size="sm" variant="secondary" onClick={onEditAll} icon={<IconEdit size={14} />}>{t("cutoffs.edit")}</Button>}
      bodyClassName="p-0"
      data-testid="cutoffs"
    >
      <p className="m-0 border-b border-hairline px-4 py-2 text-[12px] text-ink-4 md:px-5">{t("cutoffs.zoneNote", { port: facts.pol.name || facts.pol.code })}</p>
      <ul className="m-0 list-none divide-y divide-hairline p-0">
        {ordered.map((v) => (
          <CutoffRow key={v.kind} facts={facts} booking={booking} view={v} label={cutoffLabel(t, v.kind, air)} afterEtd={after.has(v.kind)} canWrite={canWrite} />
        ))}
        {unset
          .filter((k) => !ordered.some((v) => v.kind === k))
          .map((k) => (
            <CutoffRow key={k} facts={facts} booking={booking} view={{ kind: k, at: null, done: false, missed: false, tone: "neutral", leftMs: null }} label={cutoffLabel(t, k, air)} afterEtd={false} canWrite={canWrite} />
          ))}
      </ul>
    </OpsCard>
  );
}

function CutoffRow({ facts, booking, view: v, label, afterEtd, canWrite }: { facts: ShipmentFacts; booking: Booking; view: CutoffView; label: string; afterEtd: boolean; canWrite: boolean }) {
  const t = useOpsT();
  const toast = useToast();
  const errorText = useOpsErrorText();
  const write = useOpsWrite(facts);
  const set = useSetCutoff(facts.id);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string | null>(v.at);
  const save = async (at: string | null) => {
    setEditing(false);
    try {
      const r = await write.run((ifMatch) => set.mutateAsync({ bookingId: booking.id, kind: v.kind, at, opts: { ifMatch } }));
      if (r) toast(at ? t("cutoffs.saved", { kind: label }) : t("cutoffs.cleared", { kind: label }), { tone: "ok" });
    } catch (e) {
      toast(errorText(e), { tone: "block" });
    }
  };
  return (
    <li className={cn("grid grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3 md:px-5", v.missed && "bg-block-tint/40")} data-kind={v.kind} data-testid={`cutoff-${v.kind}`}>
      <span aria-hidden="true" className="flex justify-center">
        {v.done ? (
          <span className="flex size-[18px] items-center justify-center rounded-full bg-ok text-on-status">
            <IconCheck size={11} strokeWidth={3} />
          </span>
        ) : (
          <span className={cn("size-2 rounded-full", v.tone === "block" ? "bg-block" : v.tone === "warn" ? "bg-warn" : v.at ? "bg-ink-5" : "border border-ink-5")} />
        )}
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-[13.5px] font-medium text-ink">{label}</span>
          {afterEtd && <span className="text-[12px] font-medium text-warn-ink">{t("cutoff.afterEtd")}</span>}
        </div>
        {v.at ? <ZonedTime at={v.at} zone={facts.pol.timezone} inline className="text-[12.5px] text-ink-3" /> : <span className="text-[12.5px] text-ink-4">{t("cutoff.notSet")}</span>}
      </div>
      <div className="flex items-center gap-1.5">
        {v.done ? <StatusText tone="ok">{t("cutoff.done")}</StatusText> : v.at ? <Countdown to={v.at} placeTimeZone={facts.pol.timezone} placeLabel={facts.pol.name} /> : null}
        {canWrite && (
          <Popover
            open={editing}
            onOpenChange={(o) => {
              setEditing(o);
              if (o) setDraft(v.at);
            }}
            align="end"
            label={t("cutoffs.editOne", { kind: label })}
            trigger={<IconButton label={t("cutoffs.editOne", { kind: label })} icon={<IconEdit size={14} />} size="sm" />}
            className="w-[min(340px,calc(100vw-24px))] p-3"
          >
            <div className="flex flex-col gap-3">
              <DateTimeInput label={label} value={draft} onChange={setDraft} timeZone={facts.pol.timezone} />
              <div className="flex justify-between gap-2">
                <Button size="sm" variant="ghost" disabled={!v.at} onClick={() => save(null)}>
                  {t("cutoffs.clear")}
                </Button>
                <Button size="sm" variant="primary" disabled={draft === v.at} onClick={() => save(draft)}>
                  {t("cutoffs.saveOne")}
                </Button>
              </div>
            </div>
          </Popover>
        )}
      </div>
      {write.dialog}
    </li>
  );
}

/* ------------------------------------------------------------------ roll-overs and history */

function RolloverHistory({ facts, booking }: { facts: ShipmentFacts; booking: Booking }) {
  const t = useOpsT();
  const now = useNow(60_000);
  const air = facts.mode === "air";
  const rolls = [...(booking.rollovers ?? [])].sort((a, b) => b.rolled_at.localeCompare(a.rolled_at));
  if (!rolls.length) return null;
  return (
    <OpsCard id="rollovers" title={t("rollover.history")} meta={t("rollover.count", { count: rolls.length })} data-testid="rollovers">
      <ol className="m-0 flex list-none flex-col gap-4 p-0">
        {rolls.map((r) => {
          const shift = r.from_etd && r.to_etd ? Math.round((new Date(r.to_etd).getTime() - new Date(r.from_etd).getTime()) / 86_400_000) : null;
          const before = r.cutoffs_before as Record<string, string | null>;
          const afterC = r.cutoffs_after as Record<string, string | null>;
          const kinds = (["si", "vgm", "dg", "cy", "doc"] as const).filter((k) => before[cutoffColumn(k)] || afterC[cutoffColumn(k)] || before[k] || afterC[k]);
          return (
            <li key={r.id} className="flex flex-col gap-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-[13.5px] font-medium">
                  {[r.from_vessel_name, r.from_voyage_no].filter(Boolean).join(" ")} <span className="text-ink-4">→</span> {[r.to_vessel_name, r.to_voyage_no].filter(Boolean).join(" ")}
                </span>
                <time dateTime={r.rolled_at} suppressHydrationWarning className="text-[12px] text-ink-4" title={formatDate(r.rolled_at, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}>
                  {formatRelative(r.rolled_at, now)}
                </time>
              </div>
              <p className="m-0 text-[13px] text-ink-3">{r.reason}</p>
              {shift !== null && <span className="text-[12.5px] font-medium text-warn-ink">{t("rollover.shift", { days: shift })}</span>}
              {kinds.length > 0 && (
                <details className="group rounded-control border border-hairline bg-subtle">
                  <summary className="cursor-pointer list-none px-3 py-2 text-[12.5px] font-medium text-ink-3 marker:hidden hover:text-ink max-md:py-3">{t("rollover.cutoffsMoved", { count: kinds.length })}</summary>
                  <DiffView
                    className="px-3 pb-3"
                    changes={kinds.map((k) => {
                      const b = before[cutoffColumn(k)] ?? before[k] ?? null;
                      const a = afterC[cutoffColumn(k)] ?? afterC[k] ?? null;
                      return {
                        field: k,
                        label: cutoffLabel(t, k, air),
                        before: b ? <ZonedTime at={b} zone={facts.pol.timezone} inline /> : t("cutoff.notSet"),
                        after: a ? <ZonedTime at={a} zone={facts.pol.timezone} inline /> : t("cutoff.notSet"),
                      };
                    })}
                  />
                </details>
              )}
            </li>
          );
        })}
      </ol>
    </OpsCard>
  );
}

function EarlierBookings({ facts, bookings }: { facts: ShipmentFacts; bookings: Booking[] }) {
  const t = useOpsT();
  return (
    <details className="group rounded-card border border-hairline bg-panel shadow-raise" data-testid="earlier-bookings">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 marker:hidden md:px-5 max-md:min-h-11">
        <span className="text-heading font-semibold">{t("booking.earlier")}</span>
        <span className="text-[13px] text-ink-4">{t("booking.earlierCount", { count: bookings.length })}</span>
      </summary>
      <ul className="m-0 list-none divide-y divide-hairline border-t border-hairline p-0">
        {bookings.map((b) => {
          const carrier = partyFromFacts(facts, b.carrier_id) ?? partyFromFacts(facts, b.forwarder_id);
          return (
            <li key={b.id} className="flex flex-col gap-1 px-4 py-3 md:px-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="mono text-[13px]">{b.booking_number ?? b.booking_request_ref ?? t("booking.noNumber")}</span>
                  {carrier && <span className="truncate text-[12.5px] text-ink-4">{carrier.name}</span>}
                </span>
                <StatusText tone={bookingStatusTone(b.status)}>{t(`bookingStatus.${b.status}`)}</StatusText>
              </div>
              <span className="text-[12.5px] text-ink-3">{[b.vessel_name, b.voyage_no].filter(Boolean).join(" · ")}</span>
              {b.cancel_reason && <span className="text-[12.5px] text-ink-4">{t("booking.cancelReason", { reason: b.cancel_reason })}</span>}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

/* ------------------------------------------------------------------ transport document summary */

function TransportDocumentCard({ facts, doc, loading, canWrite, onOpen, hasBooking }: { facts: ShipmentFacts; doc: TransportDocument | null; loading: boolean; canWrite: boolean; onOpen: (id: string | null) => void; hasBooking: boolean }) {
  const t = useOpsT();
  const air = facts.mode === "air";
  const steps = STATUS_ORDER.map((s) => t(`transportDocument.status.${s}`));
  const action = doc ? nextAction(doc.status) : null;
  return (
    <OpsCard
      id="td"
      eyebrow={doc ? (air ? t("td.eyebrowAir") : t("td.eyebrow")) : undefined}
      title={doc ? documentCode(doc) : air ? t("td.eyebrowAir") : t("td.eyebrow")}
      meta={doc?.number ? <span className="mono">{doc.document_type_code === "AWB" ? formatAwbNumber(doc.number) : doc.number}</span> : undefined}
      actions={doc && <Button size="sm" variant="ghost" onClick={() => onOpen(doc.id)}>{t("td.open")}</Button>}
      data-testid="td-card"
    >
      {loading ? (
        <div className="h-16 animate-pulse rounded-control bg-subtle" />
      ) : doc ? (
        <div className="flex flex-col gap-4">
          <Stepper vertical steps={steps} current={doc.status === "released" ? STATUS_ORDER.length : statusStep(doc.status) + 1} label={t("td.progress")} />
          {canWrite && action && (
            <Button variant="secondary" onClick={() => onOpen(doc.id)}>
              {t(`transportDocument.action.${action}`)}
            </Button>
          )}
        </div>
      ) : (
        <div className="flex flex-col items-start gap-3">
          <p className="m-0 text-[13px] text-ink-3">{hasBooking ? t("td.none") : t("td.needsBooking")}</p>
          {canWrite && (
            <Button variant="secondary" onClick={() => onOpen(null)}>
              {air ? t("td.recordAwb") : t("td.recordDraft")}
            </Button>
          )}
        </div>
      )}
    </OpsCard>
  );
}
