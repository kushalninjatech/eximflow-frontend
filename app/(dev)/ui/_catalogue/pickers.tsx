"use client";

import { useState } from "react";
import {
  ContactPicker,
  ContainerTypePicker,
  CountryPicker,
  CurrencyPicker,
  HSCodePicker,
  IncotermPicker,
  PackagePicker,
  PartyPicker,
  PaymentTermPicker,
  PortPicker,
  ProductPicker,
  RecordPicker,
  UnitPicker,
  UserPicker,
  UsersPicker,
} from "@/components/ui";
import { useUiT } from "@/components/ui/i18n";
import { Section, Specimen } from "./frame";

export function PickersSection() {
  const t = useUiT();
  const [country, setCountry] = useState("DE");
  const [currency, setCurrency] = useState("EUR");
  const [port, setPort] = useState("DEHAM");
  const [pol, setPol] = useState("");
  const [inco, setInco] = useState("FOB");
  const [hs, setHs] = useState("");
  const [unit, setUnit] = useState("KGM");
  const [pkg, setPkg] = useState("1A");
  const [ctr, setCtr] = useState("45G1");
  const [term, setTerm] = useState("pt_30_70");
  const [party, setParty] = useState("pty_rheinfeld");
  const [contact, setContact] = useState("");
  const [product, setProduct] = useState("");
  const [user, setUser] = useState("usr_3");
  const [users, setUsers] = useState<string[]>(["usr_1", "usr_4"]);
  const [record, setRecord] = useState("");
  return (
    <Section id="pickers" title={t("catalogue.groups.pickers")} description={t("catalogue.desc.pickers")}>
      <Specimen title="PartyPicker · ContactPicker" note={t("catalogue.notes.party")}>
        <PartyPicker label="Buyer" value={party} onChange={setParty} role="customer" />
        <ContactPicker label="Contact" value={contact} onChange={setContact} partyId={party} />
        <PartyPicker label="Forwarder" value="" onChange={() => {}} role="freight_forwarder" optional />
      </Specimen>
      <Specimen title="PortPicker" note={t("catalogue.notes.port")}>
        <PortPicker label="Port of discharge" value={port} onChange={setPort} />
        <PortPicker label="Port of loading (India only)" value={pol} onChange={setPol} country="IN" />
      </Specimen>
      <Specimen title="IncotermPicker" note={t("catalogue.notes.incoterm")}>
        <IncotermPicker label="Incoterm" value={inco} onChange={setInco} />
      </Specimen>
      <Specimen title="HSCodePicker" note={t("catalogue.notes.hs")}>
        <HSCodePicker label="HS code" value={hs} onChange={setHs} country="IN" hint="Type 0801 or “cashew”; national lines for India appear after 2 characters" />
      </Specimen>
      <Specimen title="CountryPicker · CurrencyPicker">
        <CountryPicker label="Country" value={country} onChange={setCountry} />
        <CurrencyPicker label="Currency" value={currency} onChange={setCurrency} />
      </Specimen>
      <Specimen title="UnitPicker · PackagePicker · ContainerTypePicker">
        <UnitPicker label="Unit" value={unit} onChange={setUnit} />
        <PackagePicker label="Package" value={pkg} onChange={setPkg} />
        <ContainerTypePicker label="Container" value={ctr} onChange={setCtr} />
      </Specimen>
      <Specimen title="PaymentTermPicker · ProductPicker">
        <PaymentTermPicker label="Payment terms" value={term} onChange={setTerm} />
        <ProductPicker label="Product" value={product} onChange={setProduct} />
      </Specimen>
      <Specimen title="UserPicker · RecordPicker">
        <UserPicker label="Owner" value={user} onChange={setUser} />
        <UsersPicker label="Watchers" value={users} onChange={setUsers} />
        <RecordPicker label="Link to" value={record} onChange={setRecord} hint="Any record: shipment, order, invoice, party…" />
      </Specimen>
    </Section>
  );
}
