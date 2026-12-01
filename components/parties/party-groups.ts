import { PARTY_TYPES, type PartiesGroupBy, type PartyChannel, type PartyRow, type PartyStat, type PartyType } from "@/lib/api/parties/legacy";
import { formatMoneyCompact } from "@/lib/format";
import type { ViewGroup, ViewItem } from "@/components/orders/views/grouped";
import { C, type Glyph } from "@/components/orders/views/parts";

export const TYPE_COLOR: Record<PartyType, string> = {
  customer: C.action,
  supplier: C.ok,
  forwarder: C.warn,
  cha: "#0d9488",
  bank: "#0891b2",
  carrier: C.ink3,
};

export const CHANNELS: { key: PartyChannel; label: string; color: string; badge: string }[] = [
  { key: "email", label: "Email", color: C.action, badge: "bg-action-tint text-action" },
  { key: "whatsapp", label: "WhatsApp", color: C.okInk, badge: "bg-[#DCFCE7] text-ok-ink" },
  { key: "portal", label: "Portal", color: C.ink3, badge: "bg-canvas text-ink-3" },
  { key: "phone", label: "Phone", color: C.warnInk, badge: "bg-[#FEF3C7] text-warn-ink" },
];

export const channelInfo = (c: PartyChannel) => CHANNELS.find((x) => x.key === c) ?? CHANNELS[0];
export const typeLabel = (t: PartyType) => PARTY_TYPES.find((x) => x.key === t)?.label ?? t;
export const locationOf = (p: Pick<PartyRow, "city" | "country">) => `${p.city}, ${p.country}`;
export const statText = (s: PartyStat) => ("money" in s ? formatMoneyCompact(s.money) : s.value);
export const openText = (p: PartyRow) => (p.open_count === null ? "—" : `${p.open_count} open`);

const glyph = (color: string): Glyph => ({ color, pct: 100 });

export interface PartyColumn {
  key: string;
  label: string;
  color: string;
  items: PartyRow[];
}

/** Columns for grouping the directory by type or preferred channel, in directory order. */
export function partyColumns(rows: PartyRow[], groupBy: PartiesGroupBy, showEmpty: boolean): PartyColumn[] {
  const defs =
    groupBy === "type"
      ? PARTY_TYPES.map((t) => ({ key: t.key as string, label: t.plural, color: TYPE_COLOR[t.key], match: (p: PartyRow) => p.type === t.key }))
      : CHANNELS.map((c) => ({ key: c.key as string, label: c.label, color: c.color, match: (p: PartyRow) => p.preferred_channel === c.key }));
  const cols = defs.map((d) => ({ key: d.key, label: d.label, color: d.color, items: rows.filter(d.match) }));
  return showEmpty ? cols : cols.filter((c) => c.items.length > 0);
}

export function partyViewItem(p: PartyRow, selected: string | null): ViewItem {
  const ch = channelInfo(p.preferred_channel);
  return {
    id: p.id,
    code: locationOf(p),
    title: p.name,
    sub: [`${p.headline.label} ${statText(p.headline)}`, p.primary_contact].filter(Boolean).join(" · "),
    glyph: glyph(TYPE_COLOR[p.type]),
    glyphLabel: typeLabel(p.type),
    chips: [{ text: ch.label, dot: ch.color }, { text: typeLabel(p.type) }],
    avatarName: p.name,
    date: openText(p),
    foot: `${locationOf(p)} · ${p.languages.join(", ")}`,
    selected: p.id === selected,
  };
}

export const partyGlyph = glyph;

/** Group the directory for the List layout (by type or preferred channel). */
export function groupParties(rows: PartyRow[], groupBy: PartiesGroupBy, showEmpty: boolean, selected: string | null): ViewGroup[] {
  return partyColumns(rows, groupBy, showEmpty).map((c) => ({
    key: c.key,
    label: c.label,
    count: c.items.length,
    glyph: glyph(c.color),
    items: c.items.map((p) => partyViewItem(p, selected)),
  }));
}
