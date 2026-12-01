"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useNavCounts } from "@/lib/api/me";
import { cn } from "@/lib/cn";
import { IconMenu } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/overlay";
import { automationNav, isActive, mobileNav, primaryNav, settingsNav } from "./nav";

/** Bottom tab bar under 1024px, plus a "More" sheet with every destination. */
export function MobileNav() {
  const pathname = usePathname();
  const { data: counts } = useNavCounts();
  const [more, setMore] = useState(false);
  const rest = [...primaryNav, ...automationNav, settingsNav].filter((i) => !mobileNav.some((m) => m.href === i.href));
  return (
    <>
      <nav aria-label="Primary mobile" className="fixed inset-x-0 bottom-0 z-[60] flex h-16 items-center justify-around border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md shell:hidden">
        {mobileNav.map((item) => {
          const active = isActive(pathname, item.href);
          const Icon = item.icon!;
          const n = item.count && counts ? counts[item.count] : 0;
          return (
            <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={cn("relative flex min-h-11 min-w-14 flex-col items-center justify-center gap-[3px] text-[11px]", active ? "font-semibold text-action" : "text-ink-3 hover:text-ink")}>
              <Icon size={20} />
              {item.label}
              {item.urgent && n > 0 && <span className="absolute right-2 top-0 rounded-full bg-ai px-1.5 text-[10px] font-semibold text-white">{n}</span>}
            </Link>
          );
        })}
        <button type="button" onClick={() => setMore(true)} className="flex min-h-11 min-w-14 flex-col items-center justify-center gap-[3px] text-[11px] text-ink-3">
          <IconMenu size={20} />
          More
        </button>
      </nav>
      <Sheet open={more} onClose={() => setMore(false)} title="All pages">
        <ul className="m-0 flex list-none flex-col p-2">
          {rest.map((i) => (
            <li key={i.href}>
              <Link href={i.href} onClick={() => setMore(false)} className="flex h-12 items-center rounded-control px-3 text-[15px] text-ink hover:bg-canvas">
                {i.label}
              </Link>
            </li>
          ))}
        </ul>
      </Sheet>
    </>
  );
}
