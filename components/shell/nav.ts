import type { ComponentType, SVGProps } from "react";
import type { NavCounts } from "@/lib/api/me";
import {
  IconCash, IconCheck, IconClipboard, IconDoc, IconInbox, IconPlug, IconPulse, IconRules, IconSettings, IconShip, IconSpark, IconUsers,
} from "@/components/ui/icons";

export interface NavItem {
  href: string;
  label: string;
  icon?: ComponentType<SVGProps<SVGSVGElement> & { size?: number }>;
  /** AI-only gradient square instead of an icon. */
  ai?: "purser" | "automations";
  count?: keyof NavCounts;
  /** Count shown as a gradient badge (decisions waiting on a person). */
  urgent?: boolean;
}

export const primaryNav: NavItem[] = [
  { href: "/", label: "Operations", icon: IconPulse },
  { href: "/purser", label: "Purser", ai: "purser" },
  { href: "/approvals", label: "Approvals", icon: IconCheck, count: "approvals", urgent: true },
  { href: "/shipments", label: "Shipments", icon: IconShip, count: "shipments" },
  { href: "/orders", label: "Orders", icon: IconClipboard, count: "orders" },
  { href: "/inbox", label: "Inbox", icon: IconInbox, count: "inbox" },
  { href: "/documents", label: "Documents", icon: IconDoc },
  { href: "/payments", label: "Payments", icon: IconCash },
  { href: "/parties", label: "Parties", icon: IconUsers },
];

export const automationNav: NavItem[] = [
  { href: "/automations", label: "Automations", ai: "automations" },
  { href: "/rule-packs", label: "Rule packs", icon: IconRules },
  { href: "/integrations", label: "Integrations", icon: IconPlug },
];

export const settingsNav: NavItem = { href: "/settings", label: "Settings", icon: IconSettings };

export const mobileNav: NavItem[] = [
  { href: "/", label: "Home", icon: IconPulse },
  { href: "/approvals", label: "Approvals", icon: IconCheck, count: "approvals", urgent: true },
  { href: "/shipments", label: "Shipments", icon: IconShip },
  { href: "/inbox", label: "Inbox", icon: IconInbox },
  { href: "/purser", label: "Purser", icon: IconSpark },
];

export function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}
