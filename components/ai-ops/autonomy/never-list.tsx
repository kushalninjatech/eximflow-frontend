"use client";

/** The permanent "Never automatic" list (plan §6.8): what always needs a person, whatever anyone sets. */
import { neverAutomaticList } from "@/lib/api/autonomy/logic/matrix";
import { cn } from "@/lib/cn";
import { IconLock } from "@/components/ui/icons";
import { useAiT } from "../shared";

export function NeverList({ compact, className }: { compact?: boolean; className?: string }) {
  const { t, tx } = useAiT();
  const list = neverAutomaticList();
  return (
    <section aria-labelledby="never-title" className={cn("rounded-card border border-hairline bg-panel shadow-raise", className)} data-never-list>
      <header className="flex items-start gap-3 border-b border-hairline px-4 py-3">
        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-subtle text-ink-3">
          <IconLock size={13} />
        </span>
        <div>
          <h2 id="never-title" className="m-0 text-[13.5px] font-semibold">
            {t("autonomy.never")}
          </h2>
          <p className="m-0 text-[12px] text-ink-4">{t("autonomy.neverHint")}</p>
        </div>
      </header>
      <ul className={cn("m-0 list-none p-0", compact ? "flex flex-col gap-0.5 px-4 py-2.5" : "grid gap-x-6 gap-y-1 px-4 py-3 sm:grid-cols-2")}>
        {list.map((a) => (
          <li key={a} className="flex items-center gap-2 py-1 text-[13px] text-ink-2">
            <span aria-hidden="true" className="size-1 shrink-0 rounded-full bg-ink-5" />
            {tx(`actions.${a}`)}
          </li>
        ))}
        <li className="flex items-center gap-2 py-1 text-[13px] text-ink-2">
          <span aria-hidden="true" className="size-1 shrink-0 rounded-full bg-ink-5" />
          {t("autonomy.neverFirstContact")}
        </li>
      </ul>
    </section>
  );
}
