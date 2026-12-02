"use client";

// SHP-19 Freight quotes (P1) — request, enter, compare and choose forwarder quotes on this shipment's lane.
// Comparison: landed cost (by side on expand), transit days, free days at destination and what they're worth,
// adjusted cost, validity, tags (Best value, Cheapest, Fastest, Most free days); excluded quotes are greyed with
// the reason. Choosing and asking for a booking wait in Approvals. A requested quote with a reply in the inbox can
// be read by AI (`freight_quotes`), and is "needs review" until a person confirms; the manual twin is Enter quote.
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { Button, Callout, DateInput, Dialog, Drawer, EmptyState, IconChevronDown, IconPlus, IconTrash, IconButton, MoneyInput, MoneyText, NumberInput, PartyPicker, Pill, Select, TextInput, useToast } from "@/components/ui";
import { AiLabel, AiMark } from "@/components/ai";
import { formatDate } from "@/lib/format";
import { useAiFeature } from "@/lib/api/me";
import { useParty } from "@/lib/api/reference";
import { useErrorText } from "@/lib/i18n/errors";
import {
  relatedHref,
  useCompareQuotes,
  useConfirmFreightQuote,
  useCreateFreightQuote,
  useParseQuoteReply,
  useReplaceFreightQuote,
  useRequestBooking,
  useRequestQuotes,
  useSelectFreightQuote,
  useShipmentQuotes,
  type ChargeBasis,
  type ChargeCode,
  type ChargeSide,
  type ComparedQuote,
  type FreightChargeInput,
  type FreightQuote,
} from "@/lib/api/shipments";
import { CHARGE_SIDE_OF, chargesOf, landedCost, quoteActions, quoteDaysLeft } from "@/lib/api/shipments/logic";
import { looseT, useShipT } from "../i18n";
import { useShipmentRecord } from "../record/context";
import { DialogActions, DialogError, useResetOnOpen } from "../dialogs/common";
import { Section, SectionState, TabTitle } from "./section";

const CODES: ChargeCode[] = ["OCEAN", "BAF", "CAF", "PSS", "GRI", "LSS", "EBS", "WRS", "ETS", "THC", "DOC", "SEAL", "ISPS", "DO", "CUSTOMS", "OTHER"];
const today = () => new Date().toISOString().slice(0, 10);

function Money({ m, hidden }: { m: { amount: string; currency: string } | null | undefined; hidden?: boolean }) {
  return m ? <MoneyText amount={m.amount} currency={m.currency} size="sm" hidden={hidden} /> : <span className="text-ink-4">—</span>;
}

/* ------------------------------------------------------------------ request quotes */

function RequestDialog({ open, onClose, lane, equipment, count }: { open: boolean; onClose: () => void; lane: { origin: string; destination: string }; equipment: string; count: number }) {
  const t = useShipT();
  const router = useRouter();
  const toast = useToast();
  const ctx = useShipmentRecord();
  const formId = useId();
  const request = useRequestQuotes(ctx.id);
  const [providers, setProviders] = useState<string[]>([]);
  const [next, setNext] = useState("");
  const [ready, setReady] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<{ name: string | null; reason: string }[]>([]);
  useResetOnOpen(open ? "open" : null, () => {
    setProviders([]);
    setReady(null);
    setSkipped([]);
  });
  useEffect(() => {
    if (open) {
      request.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- clear the last attempt's error when it opens
  }, [open]);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    request.mutate(
      { lane, equipment, container_count: count, cargo_ready_date: ready, provider_party_ids: providers.length ? providers : null },
      {
        onSuccess: (r) => {
          setSkipped(r.skipped);
          toast(t("freight.requested", { count: r.quotes.length }), { tone: "ok", action: { label: t("tracking.planner.openApprovals"), onClick: () => router.push(relatedHref.approvals()) } });
          if (!r.skipped.length) onClose();
        },
      },
    );
  };
  return (
    <Dialog open={open} onClose={onClose} size="md" title={t("freight.requestTitle")} description={t("freight.requestDescription", { lane: `${lane.origin} → ${lane.destination}`, equipment, count })} footer={<DialogActions form={formId} onCancel={onClose} busy={request.isPending} primary={t("freight.requestAction", { count: providers.length })} />}>
      <form id={formId} onSubmit={submit} noValidate className="flex flex-col gap-3 px-5 py-4">
        <PartyPicker
          label={t("freight.addForwarder")}
          role="freight_forwarder"
          value={next}
          onChange={(id) => {
            if (id && !providers.includes(id)) setProviders((p) => [...p, id]);
            setNext("");
          }}
          hint={t("freight.forwardersHint")}
        />
        {providers.length > 0 && (
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {providers.map((p) => (
              <li key={p}>
                <ForwarderChip id={p} onRemove={() => setProviders((x) => x.filter((y) => y !== p))} />
              </li>
            ))}
          </ul>
        )}
        <DateInput label={t("freight.cargoReady")} optional value={ready} onChange={setReady} min={today()} />
        {skipped.length > 0 && (
          <Callout tone="warn" title={t("freight.skipped")}>
            <ul className="m-0 list-none p-0">
              {skipped.map((s, i) => (
                <li key={i}>
                  {s.name ?? "—"}: {s.reason}
                </li>
              ))}
            </ul>
          </Callout>
        )}
        <DialogError error={request.error} />
      </form>
    </Dialog>
  );
}

function ForwarderChip({ id, onRemove }: { id: string; onRemove: () => void }) {
  const t = useShipT();
  return (
    <span className="inline-flex h-7 items-center gap-1 rounded-full border border-line bg-subtle ps-2.5 pe-1 text-[12.5px] text-ink-2">
      <PartyName id={id} />
      <button type="button" onClick={onRemove} aria-label={t("freight.removeForwarder")} className="flex size-5 items-center justify-center rounded-full text-ink-4 hover:bg-line hover:text-ink">
        ×
      </button>
    </span>
  );
}

function PartyName({ id }: { id: string }) {
  const p = useParty(id);
  return <>{p.data?.legal_name ?? id.slice(0, 8)}</>;
}

/* ------------------------------------------------------------------ enter / edit a quote (manual twin) */

interface ChargeRow extends FreightChargeInput {
  key: number;
}

function QuoteDrawer({ open, onClose, quote, lane, equipment, count }: { open: boolean; onClose: () => void; quote: FreightQuote | null; lane: { origin: string; destination: string }; equipment: string; count: number }) {
  const t = useShipT();
  const toast = useToast();
  const ctx = useShipmentRecord();
  const formId = useId();
  const create = useCreateFreightQuote(ctx.id);
  const replace = useReplaceFreightQuote(ctx.id);
  const [provider, setProvider] = useState("");
  const [carrier, setCarrier] = useState("");
  const [transit, setTransit] = useState("");
  const [freeOrigin, setFreeOrigin] = useState("");
  const [freeDest, setFreeDest] = useState("");
  const [valid, setValid] = useState<string | null>(null);
  const [rows, setRows] = useState<ChargeRow[]>([]);
  const [tried, setTried] = useState(false);
  const currency = ctx.detail.value_currency ?? "USD";

  useResetOnOpen(open ? (quote?.id ?? "new") : null, () => {
    setProvider(quote?.provider_party_id ?? "");
    setCarrier(quote?.carrier_name ?? "");
    setTransit(quote?.transit_days?.toString() ?? "");
    setFreeOrigin(quote?.free_days_origin?.toString() ?? "");
    setFreeDest(quote?.free_days_destination?.toString() ?? "");
    setValid(quote?.valid_until ?? null);
    setRows(quote ? chargesOf(quote).map((c, i) => ({ ...c, key: i })) : [{ key: 0, code: "OCEAN", side: "freight", basis: "per_container", currency, unit_amount: "" }]);
    setTried(false);
  });
  useEffect(() => {
    if (open) {
      create.reset();
      replace.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- clear the last attempt's error when it opens
  }, [open]);

  const priced = rows.filter((r) => r.unit_amount !== "" && !Number.isNaN(Number(r.unit_amount)));
  const landed = useMemo(() => (priced.length ? landedCost(priced, count) : null), [priced, count]);
  const missingProvider = !provider;
  const setRow = (key: number, patch: Partial<ChargeRow>) => setRows((p) => p.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const busy = create.isPending || replace.isPending;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (missingProvider || !priced.length) return;
    const body = {
      provider_party_id: provider,
      carrier_name: carrier || null,
      origin: lane.origin,
      destination: lane.destination,
      equipment,
      container_count: count,
      transit_days: transit ? Number(transit) : null,
      free_days_origin: freeOrigin ? Number(freeOrigin) : null,
      free_days_destination: freeDest ? Number(freeDest) : null,
      valid_until: valid,
      charges: priced.map((r) => ({ code: r.code, side: r.side, basis: r.basis, currency: r.currency, unit_amount: r.unit_amount, description: r.description ?? null })),
    };
    const done = () => (toast(quote ? t("freight.quoteSaved") : t("freight.quoteAdded"), { tone: "ok" }), onClose());
    if (quote) replace.mutate({ quote, body }, { onSuccess: done });
    else create.mutate(body, { onSuccess: done });
  };

  const sides: ChargeSide[] = ["freight", "origin", "destination"];
  const bases: ChargeBasis[] = ["per_container", "per_bl", "per_shipment"];
  return (
    <Drawer
      open={open}
      onClose={onClose}
      size="md"
      title={quote ? t("freight.editQuote") : t("freight.enterQuote")}
      description={t("freight.enterDescription", { lane: `${lane.origin} → ${lane.destination}`, equipment, count })}
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-[13px] text-ink-3">{landed?.landed ? <>{t("freight.landed")} <MoneyText amount={landed.landed.amount} currency={landed.landed.currency} size="sm" className="font-semibold" /></> : landed && landed.totals.length > 1 ? t("freight.mixed") : null}</span>
          <span className="flex gap-2">
            <Button variant="ghost" onClick={onClose} disabled={busy}>
              {t("dialogs.cancel")}
            </Button>
            <Button variant="primary" type="submit" form={formId} loading={busy}>
              {t("freight.saveQuote")}
            </Button>
          </span>
        </div>
      }
    >
      <form id={formId} onSubmit={submit} noValidate className="flex flex-col gap-4 px-5 py-4" data-screen="SHP-19">
        <div className="grid gap-3 sm:grid-cols-2">
          <PartyPicker label={t("freight.forwarder")} required role="freight_forwarder" value={provider} onChange={setProvider} error={tried && missingProvider ? t("freight.forwarderNeeded") : undefined} />
          <TextInput label={t("freight.carrier")} optional value={carrier} onChange={setCarrier} />
          <NumberInput label={t("freight.transit")} optional value={transit} onChange={setTransit} min="0" scale={0} suffix={t("freight.daysUnit")} />
          <DateInput label={t("freight.validUntil")} optional value={valid} onChange={setValid} />
          <NumberInput label={t("freight.freeOrigin")} optional value={freeOrigin} onChange={setFreeOrigin} min="0" max="365" scale={0} />
          <NumberInput label={t("freight.freeDestination")} optional value={freeDest} onChange={setFreeDest} min="0" max="365" scale={0} />
        </div>
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-1 text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-4">{t("freight.charges")}</legend>
          {rows.map((r) => (
            <div key={r.key} className="grid grid-cols-2 gap-2 rounded-control border border-hairline p-2 sm:grid-cols-[110px_120px_1fr_auto]">
              <Select label={t("freight.code")} labelHidden size="sm" value={r.code} onChange={(c) => setRow(r.key, { code: c as ChargeCode, side: CHARGE_SIDE_OF[c as ChargeCode] })} options={CODES.map((c) => ({ value: c, label: c }))} />
              <Select label={t("freight.basis")} labelHidden size="sm" value={r.basis ?? "per_container"} onChange={(b) => setRow(r.key, { basis: b as ChargeBasis })} options={bases.map((b) => ({ value: b, label: t(`freight.basisLabel.${b}`) }))} />
              <MoneyInput label={t("freight.amount")} labelHidden value={{ amount: String(r.unit_amount ?? ""), currency: r.currency }} onChange={(m) => setRow(r.key, { unit_amount: m.amount, currency: m.currency })} className="col-span-2 sm:col-span-1" />
              <div className="flex items-center gap-1">
                <Select label={t("freight.side")} labelHidden size="sm" value={r.side} onChange={(s) => setRow(r.key, { side: s as ChargeSide })} options={sides.map((s) => ({ value: s, label: t(`freight.sideLabel.${s}`) }))} />
                <IconButton label={t("freight.removeCharge")} icon={<IconTrash size={14} />} onClick={() => setRows((p) => p.filter((x) => x.key !== r.key))} disabled={rows.length === 1} />
              </div>
            </div>
          ))}
          <Button variant="dashed" icon={<IconPlus size={13} />} onClick={() => setRows((p) => [...p, { key: Math.max(-1, ...p.map((x) => x.key)) + 1, code: "THC", side: "origin", basis: "per_container", currency: p[0]?.currency ?? currency, unit_amount: "" }])}>
            {t("freight.addCharge")}
          </Button>
          {tried && !priced.length && <p role="alert" className="m-0 text-[12.5px] text-block-ink">{t("freight.chargeNeeded")}</p>}
        </fieldset>
        {landed && (
          <dl className="m-0 grid grid-cols-3 gap-2 rounded-control bg-subtle px-3 py-2 text-[12.5px]">
            {sides.map((s) => (
              <div key={s}>
                <dt className="text-ink-4">{t(`freight.sideLabel.${s}`)}</dt>
                <dd className="m-0 flex flex-col">{landed.by_side[s].length ? landed.by_side[s].map((m) => <Money key={m.currency} m={m} />) : <span className="text-ink-4">—</span>}</dd>
              </div>
            ))}
          </dl>
        )}
        <DialogError error={create.error ?? replace.error} />
      </form>
    </Drawer>
  );
}

/* ------------------------------------------------------------------ comparison */

function QuoteRow({ c, recommended, onEdit }: { c: ComparedQuote; recommended: boolean; onEdit: (q: FreightQuote) => void }) {
  const t = useShipT();
  const router = useRouter();
  const l = looseT(t);
  const toast = useToast();
  const errorText = useErrorText();
  const ctx = useShipmentRecord();
  const ai = useAiFeature("freight_quotes");
  const [open, setOpen] = useState(false);
  const q = c.quote;
  const acts = quoteActions(q);
  const confirm = useConfirmFreightQuote(ctx.id);
  const select = useSelectFreightQuote(ctx.id);
  const booking = useRequestBooking(ctx.id);
  const parse = useParseQuoteReply(ctx.id);
  const left = quoteDaysLeft(q, today());
  const excluded = !!c.excluded;
  const fail = (e: unknown) => toast(errorText(e), { tone: "block" });

  return (
    <>
      <tr className={cn("border-b border-hairline align-top last:border-0", excluded && "text-ink-4", recommended && "bg-ok-tint/30")}>
        <td className="py-2.5 pe-3 ps-4 md:ps-5">
          <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex items-start gap-1.5 rounded-sm text-start">
            <IconChevronDown size={13} className={cn("mt-1 shrink-0 text-ink-4 transition-transform", !open && "-rotate-90 rtl:rotate-90")} />
            <span className="min-w-0">
              <span className={cn("block text-[13.5px] font-medium", excluded ? "text-ink-4" : "text-ink")}>{q.provider_name ?? "—"}</span>
              <span className="block text-[12px] text-ink-4">{q.carrier_name ?? t("freight.carrierUnknown")}</span>
            </span>
          </button>
          <div className="mt-1 flex flex-wrap gap-1 ps-5">
            {c.tags.map((tag) => (
              <Pill key={tag} tone={tag === "best_value" ? "ok" : "neutral"}>
                {l(`freight.tag.${tag}`, tag)}
              </Pill>
            ))}
            {q.needs_review && <AiLabel size="xs">{t("freight.readByAi")}</AiLabel>}
            {excluded && <span className="text-[11.5px]">{c.excluded_reason ?? l(`freight.excluded.${c.excluded}`, c.excluded ?? "")}</span>}
          </div>
        </td>
        <td className="py-2.5 pe-3 text-end tabular-nums">
          <Money m={c.landed} hidden={!ctx.canFinance} />
        </td>
        <td className="py-2.5 pe-3 text-end tabular-nums max-md:hidden">{q.transit_days === null ? "—" : t("freight.days", { count: q.transit_days })}</td>
        <td className="py-2.5 pe-3 text-end tabular-nums max-md:hidden">
          {q.free_days_destination === null ? "—" : t("freight.days", { count: q.free_days_destination })}
          {c.free_days_value && <div className="text-[11.5px] text-ink-4"><Money m={c.free_days_value} hidden={!ctx.canFinance} /></div>}
        </td>
        <td className="py-2.5 pe-3 text-end font-medium tabular-nums max-lg:hidden">
          <Money m={c.adjusted} hidden={!ctx.canFinance} />
        </td>
        <td className={cn("whitespace-nowrap py-2.5 pe-3 text-end text-[12.5px] tabular-nums max-lg:hidden", left !== null && left < 0 ? "text-block-ink" : left !== null && left <= 3 ? "text-warn-ink" : "text-ink-3")}>{q.valid_until ? (left !== null && left < 0 ? t("freight.expired") : t("freight.daysLeft", { count: left ?? 0 })) : "—"}</td>
        <td className="py-2.5 pe-4 text-end md:pe-5">
          <div className="flex flex-wrap justify-end gap-1.5">
            {q.status === "selected" && <span className="text-[12px] font-medium text-ok-ink">{q.booking_approval_id ? t("freight.bookingWaiting") : t("freight.chosen")}</span>}
            {q.request_approval_id && q.status === "received" && <span className="text-[12px] text-warn-ink">{t("freight.choiceWaiting")}</span>}
            {ctx.canWrite && q.status === "requested" && q.source_message_id && ai.enabled && (
              <Button size="sm" variant="ai" icon={<AiMark size={12} />} loading={parse.isPending} onClick={() => parse.mutate({ quoteId: q.id, messageId: q.source_message_id! }, { onSuccess: () => toast(t("freight.read"), { tone: "ok" }), onError: fail })}>
                {t("freight.readReply")}
              </Button>
            )}
            {ctx.canWrite && acts.confirm && (
              <Button size="sm" variant="secondary" loading={confirm.isPending} onClick={() => confirm.mutate(q, { onSuccess: () => toast(t("freight.confirmed"), { tone: "ok" }), onError: fail })}>
                {t("freight.confirm")}
              </Button>
            )}
            {ctx.canWrite && acts.select && !excluded && (
              <Button size="sm" variant={recommended ? "primary" : "secondary"} loading={select.isPending} onClick={() => select.mutate(q, { onSuccess: () => toast(t("freight.choiceSent"), { tone: "ok", action: { label: t("tracking.planner.openApprovals"), onClick: () => router.push(relatedHref.approvals()) } }), onError: fail })}>
                {t("freight.choose")}
              </Button>
            )}
            {ctx.canWrite && acts.requestBooking && (
              <Button size="sm" variant="primary" loading={booking.isPending} onClick={() => booking.mutate(q, { onSuccess: () => toast(t("freight.bookingSent"), { tone: "ok" }), onError: fail })}>
                {t("freight.askBooking")}
              </Button>
            )}
            {ctx.canWrite && acts.edit && (
              <Button size="sm" variant="ghost" onClick={() => onEdit(q)}>
                {q.status === "requested" ? t("freight.enterReply") : t("plan.edit")}
              </Button>
            )}
          </div>
        </td>
      </tr>
      {open && (
        <tr className="border-b border-hairline bg-subtle/50">
          <td colSpan={7} className="px-4 py-2.5 md:px-5">
            <div className="grid gap-3 text-[12.5px] sm:grid-cols-3">
              {(["freight", "origin", "destination"] as const).map((s) => (
                <div key={s}>
                  <div className="text-ink-4">{t(`freight.sideLabel.${s}`)}</div>
                  {q.by_side[s].length ? q.by_side[s].map((m) => <Money key={m.currency} m={m} hidden={!ctx.canFinance} />) : <span className="text-ink-4">—</span>}
                </div>
              ))}
            </div>
            {c.reasons.length > 0 && <p className="m-0 mt-2 text-[12px] text-ink-3">{c.reasons.join(" ")}</p>}
            {q.pricing_issues.length > 0 && <p className="m-0 mt-1 text-[12px] text-warn-ink">{q.pricing_issues.join(" ")}</p>}
          </td>
        </tr>
      )}
    </>
  );
}

export function FreightTab() {
  const t = useShipT();
  const ctx = useShipmentRecord();
  const d = ctx.detail;
  const quotes = useShipmentQuotes(ctx.id);
  const items = quotes.data?.items ?? [];
  const equipment = items[0]?.equipment ?? d.containers.find((c) => c.size_type)?.size_type ?? (d.is_fcl ? "40HC" : "LCL");
  const count = items[0]?.container_count ?? Math.max(1, d.containers.length);
  const lane = { origin: d.pol ?? "", destination: d.pod ?? "" };
  const [perDiem, setPerDiem] = useState<{ amount: string; currency: string }>({ amount: "", currency: d.value_currency ?? "USD" });
  const compare = useCompareQuotes(lane.origin && lane.destination && items.length ? { lane, equipment, shipment_id: ctx.id, assumed_per_diem: perDiem.amount ? perDiem : null } : null);
  const [requesting, setRequesting] = useState(false);
  const [editing, setEditing] = useState<{ quote: FreightQuote | null } | null>(null);
  const cmp = compare.data;
  const rows = cmp?.quotes ?? [];
  const waiting = items.filter((q) => q.status === "requested" && !rows.some((r) => r.quote.id === q.id));
  const noLane = !lane.origin || !lane.destination;

  return (
    <div className="flex flex-col gap-4" data-screen="SHP-19">
      <TabTitle screen="SHP-19">{t("record.tabs.freight")}</TabTitle>
      <Section
        title={t("freight.title")}
        description={noLane ? t("freight.noLane") : t("freight.lane", { lane: `${lane.origin} → ${lane.destination}`, equipment, count })}
        actions={
          ctx.canWrite && !noLane ? (
            <>
              <Button size="sm" variant="ghost" icon={<IconPlus size={13} />} onClick={() => setEditing({ quote: null })}>
                {t("freight.enterQuote")}
              </Button>
              <Button size="sm" variant="action" onClick={() => setRequesting(true)}>
                {t("freight.request")}
              </Button>
            </>
          ) : undefined
        }
        bodyClassName="p-0 md:p-0"
      >
        <div className="px-4 pt-3 md:px-5">
          <SectionState loading={quotes.isLoading || (compare.isLoading && !!items.length)} error={quotes.error ?? compare.error} onRetry={() => (quotes.refetch(), compare.refetch())} />
        </div>
        {!quotes.isLoading && !quotes.error && items.length === 0 && (
          <EmptyState compact drawing="ship" title={t("freight.empty")}>
            {t("freight.emptyBody")}
          </EmptyState>
        )}
        {cmp && cmp.recommendation.length > 0 && (
          <p className="m-0 mx-4 mb-3 rounded-control border border-ok-line bg-ok-tint/50 px-3 py-2 text-[13px] text-ink-2 md:mx-5">
            <span className="font-semibold text-ok-ink">{t("freight.recommended")}</span> {cmp.recommendation.join(" ")}
          </p>
        )}
        {rows.length > 0 && (
          <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label={t("money.scroll")}>
            <table className="w-full border-collapse text-[13px] md:min-w-[520px]">
              <caption className="sr-only">{t("freight.title")}</caption>
              <thead>
                <tr className="border-y border-hairline bg-subtle/60 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-ink-4">
                  <th scope="col" className="w-[36%] py-2 pe-3 ps-4 text-start font-semibold md:ps-5">{t("freight.forwarder")}</th>
                  <th scope="col" className="py-2 pe-3 text-end font-semibold whitespace-nowrap">{t("freight.landed")}</th>
                  <th scope="col" className="py-2 pe-3 text-end font-semibold whitespace-nowrap max-md:hidden">{t("freight.transit")}</th>
                  <th scope="col" className="py-2 pe-3 text-end font-semibold max-md:hidden">{t("freight.freeDestination")}</th>
                  <th scope="col" className="py-2 pe-3 text-end font-semibold whitespace-nowrap max-lg:hidden">{t("freight.adjusted")}</th>
                  <th scope="col" className="py-2 pe-3 text-end font-semibold whitespace-nowrap max-lg:hidden">{t("freight.validUntil")}</th>
                  <th scope="col" className="py-2 pe-4 text-end font-semibold md:pe-5"><span className="sr-only">{t("freight.actions")}</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <QuoteRow key={c.quote.id} c={c} recommended={cmp?.recommended_quote_id === c.quote.id} onEdit={(q) => setEditing({ quote: q })} />
                ))}
              </tbody>
            </table>
          </div>
        )}
        {rows.length > 0 && ctx.canFinance && (
          <div className="flex flex-wrap items-end gap-3 border-t border-hairline px-4 py-3 md:px-5">
            <MoneyInput label={t("freight.perDiem")} optional value={perDiem} onChange={setPerDiem} hint={t("freight.perDiemHint")} className="w-64" />
          </div>
        )}
      </Section>

      {waiting.length > 0 && (
        <Section title={t("freight.waiting")} count={waiting.length}>
          <ul className="m-0 flex list-none flex-col divide-y divide-hairline p-0">
            {waiting.map((q) => (
              <li key={q.id} className="flex flex-wrap items-center gap-3 py-2 text-[13px]">
                <span className="min-w-0 flex-1 truncate text-ink">{q.provider_name}</span>
                <span suppressHydrationWarning className="text-[12px] text-ink-4">{q.request_approval_id ? t("freight.rfqWaiting") : t("freight.asked", { date: formatDate(q.created_at) })}</span>
                {ctx.canWrite && (
                  <Button size="sm" variant="ghost" onClick={() => setEditing({ quote: q })}>
                    {t("freight.enterReply")}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <RequestDialog open={requesting} onClose={() => setRequesting(false)} lane={lane} equipment={equipment} count={count} />
      <QuoteDrawer open={!!editing} onClose={() => setEditing(null)} quote={editing?.quote ?? null} lane={lane} equipment={equipment} count={count} />
    </div>
  );
}

