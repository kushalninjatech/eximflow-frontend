"use client";

import { cn } from "@/lib/cn";
import { Chip, NameAvatar, PriorityGlyph, StateIcon, type Glyph, type PriorityLevel } from "./parts";

export interface ViewItem {
  id: string;
  code: string;
  title: string;
  sub: string;
  glyph: Glyph;
  glyphLabel: string;
  chips: { text: string; dot?: string }[];
  priority: PriorityLevel;
  avatarName: string;
  date: string;
  /** Board footer, e.g. "Email · 2 h ago". */
  foot: string;
  selected: boolean;
}

export interface ViewGroup {
  key: string;
  label: string;
  count: number;
  sum?: string;
  sumLabel?: string;
  glyph: Glyph;
  items: ViewItem[];
}

function GroupHead({ g, open, onToggle }: { g: ViewGroup; open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className="flex h-[38px] w-full items-center gap-[9px] rounded-control bg-[#F6F6F3] px-3.5 text-left text-[13px] text-ink hover:bg-line-soft max-shell:h-11"
    >
      <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={cn("text-ink-5 transition-transform", open && "rotate-90")}>
        <path d="M8 5l10 7-10 7z" />
      </svg>
      <StateIcon glyph={g.glyph} />
      <span className="font-medium">{g.label}</span>
      <span className="mono text-[12.5px] text-ink-4">{g.count}</span>
      {g.sum && (
        <span className="mono ml-auto text-[12px] text-ink-4 max-md:hidden" aria-label={g.sumLabel}>
          {g.sum}
        </span>
      )}
    </button>
  );
}

/** Grouped list layout: collapsible group headers with counts and sums, one row per item. */
export function GroupedList({
  groups,
  folded,
  onToggle,
  onPick,
  codeWidth = "w-24",
  label = "List",
}: {
  groups: ViewGroup[];
  folded: Record<string, boolean>;
  onToggle: (key: string) => void;
  onPick: (id: string) => void;
  codeWidth?: string;
  label?: string;
}) {
  return (
    <section aria-label={label} className="flex animate-up flex-col gap-1" style={{ animationDelay: "0.06s" }}>
      {groups.map((g) => {
        const open = !folded[g.key];
        return (
          <div key={g.key} className="flex flex-col">
            <GroupHead g={g} open={open} onToggle={() => onToggle(g.key)} />
            {open && (
              <ul className="m-0 list-none p-0">
                {g.items.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => onPick(r.id)}
                      aria-current={r.selected ? "true" : undefined}
                      className={cn(
                        "flex min-h-11 w-full items-center gap-3 border-b border-[#F2F2EF] py-1.5 pl-5 pr-3.5 text-left text-[13.5px] text-ink transition-colors hover:bg-subtle max-md:pl-3",
                        r.selected ? "bg-[#F1F8FD]" : "bg-white",
                      )}
                    >
                      <PriorityGlyph priority={r.priority} />
                      <span className={cn("mono shrink-0 whitespace-nowrap text-[12.5px] text-ink-4 max-md:hidden", codeWidth)}>{r.code}</span>
                      <StateIcon glyph={r.glyph} label={r.glyphLabel} />
                      <span className="flex min-w-0 flex-1 flex-col gap-px">
                        <span className="truncate">
                          <span className="font-medium">{r.title}</span>
                          <span className="text-ink-4 max-md:hidden"> · {r.sub}</span>
                        </span>
                        <span className="truncate text-[12px] text-ink-4 md:hidden">
                          {r.code} · {r.sub}
                        </span>
                      </span>
                      <span className="flex shrink-0 gap-1.5 max-lg:hidden">
                        {r.chips.map((h) => (
                          <Chip key={h.text} dot={h.dot}>{h.text}</Chip>
                        ))}
                      </span>
                      <NameAvatar name={r.avatarName} />
                      <span className="mono w-[84px] shrink-0 whitespace-nowrap text-right text-[12px] text-ink-4 max-md:hidden">{r.date}</span>
                    </button>
                  </li>
                ))}
                {g.items.length === 0 && <li className="py-2.5 pl-11 pr-5 text-[12.5px] text-ink-5">Nothing here</li>}
              </ul>
            )}
          </div>
        );
      })}
    </section>
  );
}

/** Board layout: one column per group, cards inside; scrolls sideways inside its own box. */
export function GroupedBoard({ groups, onPick, label = "Board" }: { groups: ViewGroup[]; onPick: (id: string) => void; label?: string }) {
  return (
    <section aria-label={label} className="animate-up overflow-x-auto pb-2.5" style={{ animationDelay: "0.06s" }}>
      <div className="flex w-max min-w-full items-start gap-3">
        {groups.map((g) => (
          <div key={g.key} role="group" aria-label={`${g.label}, ${g.count}`} className="flex w-[304px] shrink-0 flex-col gap-2 rounded-card bg-[#F6F6F3] px-2 pb-2.5 pt-2 max-shell:w-[84vw]">
            <div className="flex h-[30px] items-center gap-2 px-1.5">
              <StateIcon glyph={g.glyph} />
              <span className="text-[13px] font-medium">{g.label}</span>
              <span className="mono text-[12.5px] text-ink-4">{g.count}</span>
              {g.sum && (
                <span className="mono ml-auto text-[12px] text-ink-4" aria-label={g.sumLabel}>
                  {g.sum}
                </span>
              )}
            </div>
            {g.items.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => onPick(r.id)}
                aria-current={r.selected ? "true" : undefined}
                className={cn(
                  "flex flex-col gap-[9px] rounded-[10px] border bg-white px-[13px] py-3 text-left text-ink transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-px hover:border-ink-6 hover:shadow-[0_8px_20px_-10px_rgb(24_24_27/0.18)]",
                  r.selected ? "border-action shadow-[0_0_0_3px_rgb(22_115_200/0.12)]" : "border-[#E9E9E5] shadow-[0_1px_2px_rgb(24_24_27/0.04)]",
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="mono text-[12.5px] text-ink-4">{r.code}</span>
                  <NameAvatar name={r.avatarName} />
                </span>
                <span className="flex items-start gap-2">
                  <span className="mt-0.5 flex">
                    <StateIcon glyph={r.glyph} label={r.glyphLabel} />
                  </span>
                  <span className="text-[13.5px] font-medium leading-[1.35]">{r.title}</span>
                </span>
                <span className="text-[12.5px] leading-[1.4] text-ink-3">{r.sub}</span>
                <span className="flex flex-wrap items-center gap-1.5">
                  <Chip className="px-[5px]">
                    <PriorityGlyph priority={r.priority} />
                  </Chip>
                  {r.chips.map((h) => (
                    <Chip key={h.text} dot={h.dot}>{h.text}</Chip>
                  ))}
                </span>
                <span className="text-[12px] text-ink-4">{r.foot}</span>
              </button>
            ))}
            {g.items.length === 0 && <div className="rounded-[10px] border border-dashed border-control py-4 text-center text-[12px] text-ink-5">Nothing here</div>}
          </div>
        ))}
      </div>
    </section>
  );
}
