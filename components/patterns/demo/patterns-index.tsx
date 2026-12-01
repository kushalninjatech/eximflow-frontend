"use client";

import Link from "next/link";
import { usePatternsT } from "../i18n";

const ITEMS = ["list", "record", "create", "grid", "documents", "import", "panels", "forms", "states"] as const;

/** Index of the pattern demos (dev catalogue). */
export function PatternsIndex() {
  const t = usePatternsT();
  return (
    <div className="flex flex-col gap-5 px-4 py-6 md:px-6">
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[22px] font-semibold tracking-[-0.01em]">{t("catalogue.indexTitle")}</h1>
        <p className="m-0 max-w-2xl text-[13.5px] text-ink-3">{t("catalogue.indexBody")}</p>
      </div>
      <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3">
        {ITEMS.map((k) => (
          <li key={k}>
            <Link href={`/ui/patterns/${k}`} className="lift flex h-full flex-col gap-1.5 rounded-card border border-hairline bg-panel p-4 text-ink hover:text-ink">
              <span className="text-[14px] font-semibold">{t(`catalogue.items.${k}`)}</span>
              <span className="text-[13px] leading-5 text-ink-3">{t(`catalogue.desc.${k}`)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
