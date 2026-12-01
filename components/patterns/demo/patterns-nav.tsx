"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { usePatternsT } from "../i18n";

const ITEMS = ["list", "record", "create", "grid", "documents", "import", "panels", "forms", "states"] as const;

/** Slim tab bar across the pattern demos (dev catalogue only). */
export function PatternsNav() {
  const t = usePatternsT();
  const pathname = usePathname();
  return (
    <nav aria-label={t("catalogue.nav")} className="flex items-center gap-1 overflow-x-auto border-b border-line-soft bg-subtle px-3 py-1.5 [scrollbar-width:none] md:px-5">
      <Link href="/ui/patterns" className="mr-2 shrink-0 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-4 hover:text-ink">
        {t("catalogue.title")}
      </Link>
      {ITEMS.map((k) => {
        const href = `/ui/patterns/${k}`;
        const on = pathname === href;
        return (
          <Link
            key={k}
            href={href}
            aria-current={on ? "page" : undefined}
            className={cn("flex h-7 shrink-0 items-center rounded-[6px] px-2.5 text-[12.5px] max-md:h-9", on ? "bg-panel font-medium text-ink shadow-raise" : "text-ink-3 hover:bg-hover hover:text-ink")}
          >
            {t(`catalogue.items.${k}`)}
          </Link>
        );
      })}
    </nav>
  );
}
