"use client";

import Link from "next/link";
import type { ComponentType } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { IconBuilding, IconCash, IconChat, IconDoc, IconLink, IconMail, IconShip, IconSpark, IconTag, IconUser } from "@/components/ui/icons";

type IconC = ComponentType<{ size?: number; className?: string }>;

const ICON: Record<string, IconC> = {
  shipment: IconShip,
  document: IconDoc,
  party: IconBuilding,
  contact: IconUser,
  invoice: IconCash,
  payment: IconCash,
  quotation: IconTag,
  sales_order: IconTag,
  message_thread: IconMail,
  message: IconMail,
  memory: IconSpark,
  purser_conversation: IconChat,
};

const REF = /^[A-Z]{2,6}[-/][\w/-]+$/;

/**
 * A record Purser cited, as a chip that opens the record (⌘-click opens a new tab: it is a real link).
 * References ("EXP-0421") read in mono; names read in the body face.
 */
export function CitationChip({ type, label, href, className }: { type: string; label: string; href: string | null; className?: string }) {
  const t = useT("purser");
  const Icon = ICON[type] ?? IconLink;
  const body = (
    <>
      <Icon size={12} className="shrink-0 opacity-70" />
      <span className={cn("truncate", REF.test(label) && "mono text-[11.5px]")}>{label}</span>
    </>
  );
  const base = cn(
    "hit mx-0.5 inline-flex h-[22px] max-w-[260px] items-center gap-1 rounded-chip border px-1.5 align-[-5px] text-[12.5px] font-medium leading-none transition-colors",
    className,
  );
  if (!href)
    return (
      <span className={cn(base, "border-line bg-subtle text-ink-2")} title={label}>
        {body}
      </span>
    );
  return (
    <Link href={href} className={cn(base, "border-action/25 bg-action-tint/60 text-action hover:border-action/50 hover:bg-action-tint hover:text-action-hover")} aria-label={t("answer.openRecord", { label })}>
      {body}
    </Link>
  );
}
