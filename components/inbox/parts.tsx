import type { InboxChannel, ThreadTagKind } from "@/lib/api/inbox/legacy";
import { cn } from "@/lib/cn";

export const CHANNEL_LABEL: Record<InboxChannel, string> = { email: "Email", whatsapp: "WhatsApp", portal: "Portal" };

const CHANNEL_CHIP: Record<InboxChannel, string> = {
  email: "bg-action-tint text-action",
  whatsapp: "bg-[#e7f8ee] text-ok-ink",
  portal: "bg-canvas text-ink-2",
};

/** Outbound bubble colour per channel (WhatsApp green, email blue tint). */
export const OUT_BUBBLE: Record<InboxChannel, string> = {
  email: "bg-[#f1f8fd]",
  whatsapp: "bg-[#d9fdd3]",
  portal: "bg-canvas",
};

const TAG_CLASS: Record<ThreadTagKind, string> = {
  filed: "bg-ok-tint text-ok-ink",
  action: "bg-warn-tint text-warn-ink",
  held: "bg-block-tint text-block-ink",
  new_order: "bg-[#e3f8fb] text-[#0b6b7d]",
};

export function ChannelChip({ channel, className }: { channel: InboxChannel; className?: string }) {
  return (
    <span className={cn("shrink-0 rounded px-1.5 py-px text-[10.5px] font-semibold tracking-[0.02em]", CHANNEL_CHIP[channel], className)}>
      {CHANNEL_LABEL[channel]}
    </span>
  );
}

export function TagPill({ kind, children }: { kind: ThreadTagKind; children: React.ReactNode }) {
  return <span className={cn("rounded-[10px] px-[7px] py-px text-[11.5px]", TAG_CLASS[kind])}>{children}</span>;
}

/** Small uppercase label used in the context column. */
export function SideLabel({ children }: { children: React.ReactNode }) {
  return <h3 className="m-0 text-[11.5px] font-semibold uppercase tracking-[0.03em] text-ink-4">{children}</h3>;
}
