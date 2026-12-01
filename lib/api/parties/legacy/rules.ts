import type { PartyChannel, PartyRow, PartyType } from "./types";

/**
 * Rules for changing a party from the directory board (`PATCH /parties/{id} {type | preferred_channel}`).
 * The board's `check` and the mock adapter share them, so a drop is refused with the reason the backend gives.
 *
 * - Customers and suppliers are who you trade with; forwarders and CHAs handle your shipments. A party can be
 *   reclassified inside its family only (customer ↔ supplier, forwarder ↔ CHA).
 * - Customer ↔ supplier needs no open orders or shipments: they are booked under the current role.
 *   Forwarder ↔ CHA keeps its open jobs (many forwarders also clear customs), so it is always allowed.
 * - Banks and carriers are identified by a code (AD code, SCAC) checked when they are connected in Integrations,
 *   so nothing becomes or stops being a bank or carrier by hand.
 * - The preferred channel must be one you have a contact on.
 */

const TYPE_NAME: Record<PartyType, string> = { customer: "customer", supplier: "supplier", forwarder: "forwarder", cha: "CHA", bank: "bank", carrier: "carrier" };
const FAMILY: Record<PartyType, "trade" | "service" | "coded"> = { customer: "trade", supplier: "trade", forwarder: "service", cha: "service", bank: "coded", carrier: "coded" };
const CODE: Partial<Record<PartyType, string>> = { bank: "AD code", carrier: "SCAC code" };
const CHANNEL_NAME: Record<PartyChannel, string> = { email: "email", whatsapp: "WhatsApp", portal: "portal", phone: "phone" };

export function typeChangeRefusal(p: Pick<PartyRow, "name" | "type" | "open_count">, to: PartyType): string | null {
  const from = p.type;
  if (from === to) return null;
  if (FAMILY[from] === "coded") return `${p.name} is a ${TYPE_NAME[from]} identified by its ${CODE[from]}, so it can't be reclassified.`;
  if (FAMILY[to] === "coded") return `A ${TYPE_NAME[to]} is added from Integrations, where its ${CODE[to]} is checked.`;
  if (FAMILY[from] !== FAMILY[to]) {
    return `A ${TYPE_NAME[from]} can't become a ${TYPE_NAME[to]}. If ${p.name} also works as one, add it again as a ${TYPE_NAME[to]}.`;
  }
  if (FAMILY[from] === "trade" && (p.open_count ?? 0) > 0) {
    const n = p.open_count ?? 0;
    return `${p.name} has ${n} open ${n === 1 ? "order or shipment" : "orders and shipments"} as a ${TYPE_NAME[from]}. Close ${n === 1 ? "it" : "them"} before reclassifying.`;
  }
  return null;
}

export function channelChangeRefusal(p: Pick<PartyRow, "name" | "reachable_channels">, to: PartyChannel): string | null {
  if (p.reachable_channels.includes(to)) return null;
  if (to === "portal") return `${p.name} has no portal connected. Connect it in Integrations first.`;
  return `No ${CHANNEL_NAME[to]} contact for ${p.name}. Add one under Contacts first.`;
}
