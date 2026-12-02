"use client";

// CLM-01 New claim (create drawer): kind and direction first, then who it's with, the shipment, the amount and
// the dates. "Draft with AI" fills it from a complaint or a surveyor's report as suggestions; nothing saves itself.
import { useMemo, useState } from "react";
import { Button, Combobox, DateInput, Drawer, Flag, MoneyInput, Segmented, Select, TextInput, Textarea, useToast, type Option } from "@/components/ui";
import { DraftWithAiButton } from "@/components/ai";
import { usePhone } from "@/components/patterns";
import { useT } from "@/lib/i18n";
import { useErrorText } from "@/lib/i18n/errors";
import { useCreateClaim, type ClaimCreate, type ClaimDirection, type ClaimKind, type CounterpartyRole } from "@/lib/api/claims";
import { CLAIM_KINDS, DIRECTIONS_BY_KIND, validateClaim, type ClaimIssueCode } from "@/lib/api/claims/logic";
import { registerRiskDraftFixtures } from "@/lib/api/claims/drafts";
import { usePolicies } from "@/lib/api/risk";
import { usePartySearch, useShipmentSearch, worldPartyOption, worldShipmentOption, type ShipmentOption } from "@/lib/api/risk/lookups";
import { fieldErrorsOf, useResetOnOpen } from "../kit";

registerRiskDraftFixtures();

interface Values {
  kind: ClaimKind;
  direction: ClaimDirection;
  title: string;
  counterparty_id: string;
  counterparty_name: string;
  counterparty_country: string;
  role: CounterpartyRole;
  shipment: ShipmentOption | null;
  policy_id: string;
  claimed: { amount: string; currency: string };
  incident_date: string | null;
  discovered_on: string | null;
  notified_on: string | null;
  due_date: string | null;
  description: string;
}

const blank = (): Values => ({
  kind: "quality",
  direction: "received",
  title: "",
  counterparty_id: "",
  counterparty_name: "",
  counterparty_country: "",
  role: "buyer",
  shipment: null,
  policy_id: "",
  claimed: { amount: "", currency: "USD" },
  incident_date: null,
  discovered_on: null,
  notified_on: null,
  due_date: null,
  description: "",
});

function defaultRole(kind: ClaimKind, direction: ClaimDirection): CounterpartyRole {
  if (direction === "received") return "buyer";
  if (kind === "credit_insurance" || kind === "transit_damage") return "insurer";
  return "supplier";
}

const ROLES: CounterpartyRole[] = ["buyer", "insurer", "carrier", "supplier", "other"];

export function ClaimCreateDrawer({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const t = useT("risk");
  const toast = useToast();
  const errorText = useErrorText();
  const phone = usePhone();
  const create = useCreateClaim();
  const [v, setV] = useState<Values>(blank);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [summary, setSummary] = useState<string | null>(null);
  const [partyQ, setPartyQ] = useState("");
  const [shipQ, setShipQ] = useState("");
  const [partyPicked, setPartyPicked] = useState<Option | undefined>();
  const [shipPicked, setShipPicked] = useState<Option | undefined>();
  const parties = usePartySearch(partyQ);
  const ships = useShipmentSearch(shipQ);
  const policies = usePolicies({}, { enabled: open });

  useResetOnOpen(open, () => {
      setV(blank());
      setErrors({});
      setSummary(null);
      setPartyPicked(undefined);
      setShipPicked(undefined);
  });

  const set = <K extends keyof Values>(k: K, value: Values[K]) => setV((s) => ({ ...s, [k]: value }));
  const directions = DIRECTIONS_BY_KIND[v.kind];
  const setKind = (kind: ClaimKind) =>
    setV((s) => {
      const direction = DIRECTIONS_BY_KIND[kind].includes(s.direction) ? s.direction : DIRECTIONS_BY_KIND[kind][0];
      return { ...s, kind, direction, role: s.counterparty_id ? s.role : defaultRole(kind, direction) };
    });
  const setDirection = (direction: ClaimDirection) => setV((s) => ({ ...s, direction, role: s.counterparty_id ? s.role : defaultRole(s.kind, direction) }));

  const insurerPolicies = useMemo(
    () => policies.items.filter((p) => !p.archived_at && (v.kind === "credit_insurance" ? p.kind === "credit" : p.kind !== "credit")),
    [policies.items, v.kind],
  );
  const showPolicy = v.direction === "filed" && (v.role === "insurer" || v.kind === "credit_insurance");

  const partyOptions: Option[] = (parties.data ?? []).map((p) => ({ value: p.id, label: p.name, hint: p.country, leading: <Flag country={p.country} size={14} /> }));
  const shipOptions: Option[] = (ships.data ?? []).map((s) => ({ value: s.id, label: s.ref, hint: s.buyer_name ?? undefined, description: [s.origin, s.destination].filter(Boolean).join(" → ") }));

  const pickShipment = (id: string, o?: Option) => {
    const s = (ships.data ?? []).find((x) => x.id === id) ?? null;
    setShipPicked(o);
    setV((cur) => {
      const next = { ...cur, shipment: s };
      if (s && cur.direction === "received" && !cur.counterparty_id && s.buyer_id && s.buyer_name) {
        next.counterparty_id = s.buyer_id;
        next.counterparty_name = s.buyer_name;
        next.counterparty_country = s.buyer_country ?? "";
        setPartyPicked({ value: s.buyer_id, label: s.buyer_name, hint: s.buyer_country ?? undefined });
      }
      return next;
    });
  };

  const body = (): ClaimCreate => ({
    kind: v.kind,
    direction: v.direction,
    title: v.title.trim(),
    counterparty: { party_id: v.counterparty_id && !v.counterparty_id.startsWith("new:") ? v.counterparty_id : null, name: v.counterparty_name.trim(), country: v.counterparty_country || null, role: v.role },
    buyer_name: v.shipment?.buyer_name ?? (v.direction === "received" ? v.counterparty_name.trim() || null : null),
    shipment_id: v.shipment?.id ?? null,
    shipment_ref: v.shipment?.ref ?? null,
    sales_order_ref: v.shipment?.sales_order_ref ?? null,
    invoice_ref: v.shipment?.invoice_ref ?? null,
    policy_id: showPolicy ? v.policy_id || null : null,
    claimed: { amount: v.claimed.amount, currency: v.claimed.currency },
    incident_date: v.incident_date,
    discovered_on: v.discovered_on,
    notified_on: v.notified_on,
    due_date: v.kind === "credit_insurance" ? v.due_date : null,
    description: v.description.trim() || null,
  });

  const issueText = (code: ClaimIssueCode) => t(`claims.issues.create.${code}`);

  const submit = async () => {
    const b = body();
    const issues = validateClaim(b);
    if (issues.length) {
      setErrors(Object.fromEntries(issues.map((i) => [i.field, issueText(i.code)])));
      setSummary(t("kit.fixFields", { count: issues.length }));
      return;
    }
    setErrors({});
    setSummary(null);
    try {
      const c = await create.mutateAsync(b);
      toast(t("claims.created", { ref: c.ref }), { tone: "ok" });
      // One navigation: the record replaces the list (closing first would race it with a second URL change).
      onCreated(c.id);
    } catch (err) {
      const fe = fieldErrorsOf(err);
      setErrors(fe);
      setSummary(errorText(err));
    }
  };

  const applyDraft = (values: Record<string, string>) => {
    setV((s) => {
      const n = { ...s };
      if (values.title) n.title = values.title;
      if (values.kind && (CLAIM_KINDS as readonly string[]).includes(values.kind)) n.kind = values.kind as ClaimKind;
      if (values.direction === "received" || values.direction === "filed") n.direction = values.direction;
      if (values.counterparty_id) {
        const p = worldPartyOption(values.counterparty_id);
        n.counterparty_id = values.counterparty_id;
        n.counterparty_name = p?.name ?? n.counterparty_name;
        n.counterparty_country = p?.country ?? n.counterparty_country;
        if (p) setPartyPicked({ value: p.id, label: p.name, hint: p.country });
      }
      if (values.shipment_id) {
        const sh = worldShipmentOption(values.shipment_id);
        if (sh) {
          n.shipment = sh;
          setShipPicked({ value: sh.id, label: sh.ref, hint: sh.buyer_name ?? undefined });
        }
      }
      if (values.claimed) n.claimed = { ...n.claimed, amount: values.claimed };
      if (values.incident_date) n.incident_date = values.incident_date;
      if (values.description) n.description = values.description;
      return n;
    });
  };

  const footer = (
    <div className="flex w-full items-center justify-end gap-2">
      {summary && <span role="alert" className="me-auto text-[12.5px] text-block-ink">{summary}</span>}
      <Button variant="ghost" onClick={onClose} disabled={create.isPending} size={phone ? "lg" : "md"}>
        {t("kit.cancel")}
      </Button>
      <Button variant="primary" loading={create.isPending} onClick={submit} size={phone ? "lg" : "md"}>
        {t("claims.actions.create")}
      </Button>
    </div>
  );

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size="md"
      title={t("claims.actions.newClaim")}
      description={t("claims.createHelp")}
      actions={<DraftWithAiButton formKind="claim" size="sm" current={{ title: v.title, counterparty_id: v.counterparty_id, claimed: v.claimed.amount }} onApply={applyDraft} label={t("claims.actions.draftWithAi")} />}
      footer={footer}
    >
      <form
        noValidate
        className="flex flex-col gap-4 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            void submit();
          }
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label={t("claims.col.kind")} value={v.kind} onChange={(k) => setKind(k as ClaimKind)} options={CLAIM_KINDS.map((k) => ({ value: k, label: t(`claims.kind.${k}`) }))} required />
          <div className="flex flex-col gap-1.5">
            <span className="text-[12.5px] font-medium text-ink-2">{t("claims.col.direction")}</span>
            <Segmented label={t("claims.col.direction")} value={v.direction} onChange={setDirection} items={directions.map((d) => ({ key: d, label: t(`claims.direction.${d}`) }))} />
            {errors.direction && <span className="text-[12px] text-block-ink">{errors.direction}</span>}
          </div>
        </div>
        <TextInput label={t("claims.col.title")} value={v.title} onChange={(x) => set("title", x)} required error={errors.title} placeholder={t("claims.titlePlaceholder")} maxLength={140} />
        <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
          <Combobox
            label={t("claims.col.counterparty")}
            value={v.counterparty_id}
            onChange={(id, o) => {
              setPartyPicked(o);
              const p = (parties.data ?? []).find((x) => x.id === id);
              setV((s) => ({ ...s, counterparty_id: id, counterparty_name: p?.name ?? o?.label ?? "", counterparty_country: p?.country ?? "" }));
            }}
            selectedOption={partyPicked}
            options={partyOptions}
            onQueryChange={setPartyQ}
            serverFiltered
            loading={parties.isFetching}
            required
            error={errors["counterparty.name"]}
            create={{
              label: (q) => t("claims.useName", { name: q }),
              onCreate: (q) => {
                setPartyPicked({ value: `new:${q}`, label: q });
                setV((s) => ({ ...s, counterparty_id: `new:${q}`, counterparty_name: q, counterparty_country: "" }));
              },
            }}
            listMinWidth={340}
          />
          <Select label={t("claims.roleLabel")} value={v.role} onChange={(r) => set("role", r as CounterpartyRole)} options={ROLES.map((r) => ({ value: r, label: t(`claims.counterpartyRole.${r}`) }))} />
        </div>
        <Combobox
          label={t("claims.col.shipment")}
          optional
          value={v.shipment?.id ?? ""}
          onChange={pickShipment}
          selectedOption={shipPicked}
          options={shipOptions}
          onQueryChange={setShipQ}
          serverFiltered
          loading={ships.isFetching}
          clearable
          listMinWidth={340}
          hint={v.shipment ? [v.shipment.buyer_name, v.shipment.sales_order_ref, v.shipment.invoice_ref].filter(Boolean).join(" · ") : t("claims.shipmentHelp")}
        />
        {showPolicy && (
          <Select
            label={t("claims.col.policy")}
            value={v.policy_id}
            onChange={(x) => set("policy_id", x)}
            options={insurerPolicies.map((p) => ({ value: p.id, label: `${p.policy_no} · ${p.insurer_name}`, hint: t(`insurance.kind.${p.kind}`) }))}
            placeholder={t("claims.policyPlaceholder")}
            hint={t("claims.policyHelp")}
          />
        )}
        <MoneyInput label={t("claims.fields.claimed")} value={v.claimed} onChange={(m) => set("claimed", { amount: m.amount, currency: m.currency })} required error={errors["claimed.amount"]} />
        <div className="grid gap-4 sm:grid-cols-3">
          <DateInput label={t("claims.col.incident")} value={v.incident_date} onChange={(d) => set("incident_date", d)} optional error={errors.incident_date} />
          <DateInput label={t("claims.col.discovered")} value={v.discovered_on} onChange={(d) => set("discovered_on", d)} optional error={errors.discovered_on} />
          <DateInput label={v.direction === "received" ? t("claims.col.notifiedUs") : t("claims.col.notified")} value={v.notified_on} onChange={(d) => set("notified_on", d)} optional error={errors.notified_on} />
        </div>
        {v.kind === "credit_insurance" && <DateInput label={t("claims.col.dueDate")} value={v.due_date} onChange={(d) => set("due_date", d)} hint={t("claims.dueDateHelp")} />}
        <Textarea label={t("claims.col.description")} value={v.description} onChange={(x) => set("description", x)} rows={3} optional maxLength={2000} />
      </form>
    </Drawer>
  );
}
