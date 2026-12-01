"use client";

// SO-06 Create shipment from order — pick lines and quantities (default: what's still unallocated), mode and route.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useErrorText } from "@/lib/i18n/errors";
import { Button, CountryPicker, DateInput, Dialog, DialogBody, NumberInput, PortPicker, Segmented, useToast } from "@/components/ui";
import type { Fulfilment, SalesOrder, TransportMode } from "@/lib/api/sales";
import { defaultPicks, shipmentReadiness, useCreateShipmentFromOrder, validatePicks, type ShipmentPick } from "@/lib/api/sales-orders";
import { ProblemList, useSalesT, useSalesTx } from "../shared";

const MODES: TransportMode[] = ["sea", "air", "road", "rail"];

export function ShipmentDialog({ open, onClose, so, fulfilment }: { open: boolean; onClose: () => void; so: SalesOrder; fulfilment: Fulfilment | undefined }) {
  const t = useSalesT();
  const tx = useSalesTx();
  const router = useRouter();
  const toast = useToast();
  const errorText = useErrorText();
  const create = useCreateShipmentFromOrder(so.id);
  const [picks, setPicks] = useState<ShipmentPick[]>(() => (fulfilment ? defaultPicks(so, fulfilment) : []));
  const [mode, setMode] = useState<TransportMode>("sea");
  const [pol, setPol] = useState("");
  const [pod, setPod] = useState("");
  const [dest, setDest] = useState("");
  const [etd, setEtd] = useState<string | null>(null);
  const [eta, setEta] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const readiness = shipmentReadiness(so);
  const lines = fulfilment?.lines.filter((l) => Number(l.unallocated) > 0) ?? [];

  const setQty = (lineId: string, quantity: string) =>
    setPicks((ps) => {
      const rest = ps.filter((p) => p.line_id !== lineId);
      return quantity ? [...rest, { sales_order_id: so.id, line_id: lineId, quantity }] : rest;
    });

  const submit = async () => {
    const fm = new Map(fulfilment ? [[so.id, fulfilment]] : []);
    const e = validatePicks(picks, [so], fm);
    setErrors(e);
    if (Object.keys(e).length) return;
    setError(null);
    const everything = fulfilment ? fulfilment.lines.every((l) => Number(l.unallocated) <= 0 || picks.find((p) => p.line_id === l.line_id && Number(p.quantity) === Number(l.unallocated))) : false;
    try {
      const shipment = await create.mutateAsync({
        body: { mode, pol: pol || null, pod: pod || null, destination_country: dest || null, etd: etd ? `${etd}T00:00:00Z` : null, eta: eta ? `${eta}T00:00:00Z` : null, copy_lines: everything },
        picks: everything ? undefined : picks,
      });
      toast(t("order.shipmentCreated", { ref: shipment.ref }), { tone: "ok", action: { label: t("common.open"), onClick: () => router.push(`/shipments/${shipment.id}`) } });
      onClose();
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={t("order.shipmentTitle", { ref: so.ref })}
      description={t("order.shipmentDescription")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" onClick={() => void submit()} loading={create.isPending} disabled={!readiness.ready || !picks.length}>
            {t("actions.createShipment")}
          </Button>
        </>
      }
    >
      <DialogBody className="flex flex-col gap-4">
        {!readiness.ready && <ProblemList tone="block" problems={readiness.problems} />}
        {lines.length === 0 ? (
          <p className="m-0 text-[13px] text-ink-3">{t("order.nothingToShip")}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {lines.map((l) => {
              const i = picks.findIndex((p) => p.line_id === l.line_id);
              return (
                <li key={l.line_id} className="grid grid-cols-1 items-end gap-2 rounded-control border border-hairline p-3 sm:grid-cols-[minmax(0,1fr)_180px]">
                  <span className="text-[13px]">
                    <span className="font-medium">
                      {l.line_no}. {l.description}
                    </span>
                    <span className="block text-[12px] text-ink-4">{t("order.leftToShip", { qty: l.unallocated, unit: l.unit })}</span>
                  </span>
                  <NumberInput label={t("order.shipQty", { n: l.line_no })} labelHidden value={picks[i]?.quantity ?? ""} onChange={(v) => setQty(l.line_id, v)} scale={3} min="0" max={l.unallocated} suffix={l.unit} error={i >= 0 ? errors[`${i}.quantity`] : undefined} />
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex flex-col gap-1.5">
          <span className="text-[12.5px] font-medium text-ink-2">{t("order.mode")}</span>
          <Segmented label={t("order.mode")} value={mode} onChange={setMode} items={MODES.map((m) => ({ key: m, label: tx(`order.modes.${m}`) }))} />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <PortPicker label={t("order.pol")} optional value={pol} onChange={setPol} />
          <PortPicker label={t("order.pod")} optional value={pod} onChange={setPod} />
          <CountryPicker label={t("fields.destinationCountry")} optional value={dest} onChange={setDest} />
          <div className="grid grid-cols-2 gap-3">
            <DateInput label={t("order.etd")} optional value={etd} onChange={setEtd} />
            <DateInput label={t("order.eta")} optional value={eta} onChange={setEta} min={etd ?? undefined} />
          </div>
        </div>
        {(errors._ || error) && (
          <p role="alert" className="m-0 text-[13px] text-block-ink">
            {errors._ ?? error}
          </p>
        )}
      </DialogBody>
    </Dialog>
  );
}
