import type { NeverAutomaticAction } from "@/lib/api/automations/legacy";
import { IconLock } from "./parts";

/** Brief §10: actions that always wait for a person, whatever the policy. Read-only by design. */
export function NeverAutomatic({ items }: { items: NeverAutomaticAction[] }) {
  return (
    <section aria-labelledby="never-automatic-title" className="animate-up rounded-card border border-hairline bg-subtle px-4 py-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="never-automatic-title" className="m-0 flex items-center gap-2 text-[14px] font-semibold">
          <IconLock size={14} className="text-ink-3" />
          Never automatic
        </h2>
        <span className="text-[12.5px] text-ink-4">These always wait for you in Approvals, whatever level you pick above.</span>
      </div>
      <ul className="m-0 mt-3 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2 xl:grid-cols-4">
        {items.map((n) => (
          <li key={n.key} className="flex items-start justify-between gap-3 rounded-[9px] border border-hairline bg-white px-3 py-2.5">
            <span className="min-w-0">
              <span className="block text-[13px] font-medium">{n.label}</span>
              <span className="block text-[12px] text-ink-4">{n.detail}</span>
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 text-[11.5px] font-medium text-ink-3" aria-label="Always ask, locked">
              <IconLock size={11} />
              Always ask
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
