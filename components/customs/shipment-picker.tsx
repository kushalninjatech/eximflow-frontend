"use client";

// Pick the shipment a declaration, bill or LC link belongs to (searches the shipments module's list).
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { Combobox, Flag, type Option } from "@/components/ui";
import { useShipmentSearch, type ShipmentOption } from "@/lib/api/customs/lookup";
import type { TradeDirection } from "@/lib/api/customs";

export function shipmentOption(s: ShipmentOption): Option {
  const country = s.direction === "export" ? s.destinationCountry : s.originCountry;
  return {
    value: s.id,
    label: s.ref,
    hint: s.counterparty ?? undefined,
    keywords: [s.counterparty, s.ref].filter(Boolean).join(" "),
    leading: country ? <Flag country={country} size={14} /> : undefined,
    disabled: s.closed,
  };
}

export function ShipmentPicker({
  value,
  onChange,
  label,
  direction,
  error,
  required,
  hint,
}: {
  value: ShipmentOption | null;
  onChange: (s: ShipmentOption | null) => void;
  label: string;
  direction?: TradeDirection | null;
  error?: string;
  required?: boolean;
  hint?: string;
}) {
  const t = useT("customs");
  const [q, setQ] = useState("");
  const results = useShipmentSearch(q, direction);
  const items = results.data ?? [];
  return (
    <Combobox
      label={label}
      value={value?.id ?? ""}
      required={required}
      error={error}
      hint={hint}
      placeholder={t("picker.shipmentPlaceholder")}
      emptyText={t("picker.noShipments")}
      options={items.map(shipmentOption)}
      selectedOption={value ? shipmentOption(value) : undefined}
      serverFiltered
      loading={results.isFetching}
      onQueryChange={setQ}
      listMinWidth={360}
      onChange={(id) => onChange(items.find((s) => s.id === id) ?? (value?.id === id ? value : null))}
    />
  );
}
