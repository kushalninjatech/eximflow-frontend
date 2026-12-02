"use client";

import { useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Popover as RP } from "radix-ui";
import { cn } from "@/lib/cn";
import { useUiT } from "./i18n";
import { IconCheck, IconChevronDown, IconSearch } from "./icons";
import { optionMatches, type Option } from "./combobox";
import m from "./motion.module.css";
import { surface } from "./styles";

/**
 * A compact code button inside another control (the currency of a MoneyInput, the country of a PhoneInput),
 * opening a searchable list. Type to filter, arrows to move, Enter to choose, Esc to close.
 */
export function CodePicker({ value, onChange, options, label, display, disabled, className }: { value: string; onChange: (v: string) => void; options: Option[]; label: string; display?: ReactNode; disabled?: boolean; className?: string }) {
  const t = useUiT();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();
  const filtered = useMemo(() => (q ? options.filter((o) => optionMatches(o, q)) : options), [options, q]);
  const pick = (v: string) => {
    onChange(v);
    setOpen(false);
    setQ("");
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = filtered.length;
      if (!n) return;
      const next = (active + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
      setActive(next);
      listRef.current?.querySelector(`[data-i="${next}"]`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (filtered[active]) pick(filtered[active].value);
    }
  };
  return (
    <RP.Root open={open} onOpenChange={(o) => { setOpen(o); setQ(""); setActive(Math.max(0, options.findIndex((x) => x.value === value))); }}>
      <RP.Trigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={`${label}: ${options.find((o) => o.value === value)?.label ?? value}`}
          className={cn("flex h-7 shrink-0 items-center gap-1 rounded-md px-1.5 text-[12.5px] font-medium text-ink-3 outline-none hover:bg-subtle hover:text-ink focus-visible:ring-2 focus-visible:ring-action disabled:pointer-events-none max-md:h-10", className)}
        >
          {display ?? <span className="mono">{value || "—"}</span>}
          <IconChevronDown size={11} className="text-ink-5" />
        </button>
      </RP.Trigger>
      <RP.Portal>
        <RP.Content align="end" sideOffset={8} collisionPadding={8} className={cn(m.pop, surface, "z-[126] flex w-[300px] max-w-[calc(100vw-16px)] flex-col p-1")} onKeyDown={onKey}>
          <div className="flex items-center gap-2 border-b border-hairline px-2 pb-1.5 pt-1">
            <IconSearch size={13} className="text-ink-4" />
            <input
              autoFocus
              aria-label={t("combobox.search")}
              aria-controls={listId}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setActive(0);
              }}
              placeholder={t("combobox.search")}
              className="h-7 min-w-0 flex-1 border-0 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-5 max-md:h-10"
            />
          </div>
          <ul ref={listRef} id={listId} role="listbox" aria-label={label} className="m-0 max-h-[280px] list-none overflow-y-auto p-0 pt-1">
            {filtered.length === 0 && <li className="px-3 py-2 text-[13px] text-ink-4">{t("combobox.noMatches")}</li>}
            {filtered.map((o, i) => (
              <li
                key={o.value}
                data-i={i}
                role="option"
                aria-selected={o.value === value}
                onClick={() => pick(o.value)}
                onMouseMove={() => setActive(i)}
                className={cn("flex min-h-8 cursor-pointer items-center gap-2 rounded-md px-2.5 py-1 text-[13px] max-md:min-h-11 pointer-coarse:min-h-11", i === active && "bg-subtle")}
              >
                {o.leading}
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
                {o.hint && <span className="mono text-[12px] text-ink-4">{o.hint}</span>}
                {o.value === value && <IconCheck size={13} className="text-action" />}
              </li>
            ))}
          </ul>
        </RP.Content>
      </RP.Portal>
    </RP.Root>
  );
}
