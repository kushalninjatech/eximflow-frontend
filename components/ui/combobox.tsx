"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { cn } from "@/lib/cn";
import { IconChevronDown, IconClose } from "./icons";

export interface Option {
  value: string;
  label: string;
  /** Secondary text on the right, e.g. a country or code. */
  hint?: string;
  /** Options with the same group are listed under that heading. */
  group?: string;
  /** Extra words that should match a search (codes, aliases). */
  keywords?: string;
  disabled?: boolean;
}

const FIELD =
  "flex h-10 w-full items-center gap-2 rounded-control border bg-white px-3 text-left text-[13.5px] text-ink outline-none transition-colors focus-within:border-action focus-within:shadow-[0_0_0_3px_rgb(22_115_200/0.12)] max-md:h-11";

/** Keeps a top-layer list under (or above) its field, matching its width. */
function useAnchored(anchor: RefObject<HTMLElement | null>, open: boolean) {
  const list = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    const el = list.current;
    const a = anchor.current;
    if (!open || !el || !a) return;
    try {
      el.showPopover?.();
    } catch {
      /* already open, or no Popover API (tests) */
    }
    const place = () => {
      const r = a.getBoundingClientRect();
      const below = window.innerHeight - r.bottom - 12;
      const above = r.top - 12;
      const want = Math.min(300, el.scrollHeight || 300);
      const up = below < want && above > below;
      el.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - r.width - 8))}px`;
      el.style.width = `${r.width}px`;
      el.style.maxHeight = `${Math.max(120, Math.min(300, up ? above : below))}px`;
      el.style.top = up ? "" : `${r.bottom + 4}px`;
      el.style.bottom = up ? `${window.innerHeight - r.top + 4}px` : "";
    };
    place();
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(place);
    };
    window.addEventListener("scroll", on, true);
    window.addEventListener("resize", on);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", on, true);
      window.removeEventListener("resize", on);
      try {
        el.hidePopover?.();
      } catch {
        /* closed already */
      }
    };
  }, [open, anchor]);
  return list;
}

function ListBox({
  id,
  listRef,
  options,
  active,
  value,
  onPick,
  onHover,
  empty,
  footer,
}: {
  id: string;
  listRef: RefObject<HTMLUListElement | null>;
  options: Option[];
  active: number;
  value: string;
  onPick: (o: Option) => void;
  onHover: (i: number) => void;
  empty: ReactNode;
  footer?: ReactNode;
}) {
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, listRef]);
  const headings = options.map((o, i) => (o.group && o.group !== options[i - 1]?.group ? o.group : null));
  return (
    <ul
      id={id}
      ref={listRef}
      role="listbox"
      popover="manual"
      onMouseDown={(e) => e.preventDefault()}
      className="fixed inset-auto z-[130] m-0 flex list-none flex-col overflow-y-auto rounded-card border border-control bg-white p-1 text-ink shadow-[0_18px_44px_-14px_rgb(24_24_27/0.28)]"
    >
      {options.length === 0 && !footer && <li className="px-3 py-2.5 text-[13px] text-ink-4">{empty}</li>}
      {options.map((o, i) => {
        const heading = headings[i];
        return (
          <li key={o.value} role="presentation">
            {heading && <div className="px-2.5 pb-1 pt-2 text-[11px] font-medium uppercase tracking-[0.04em] text-ink-4">{heading}</div>}
            <div
              id={`${id}-${i}`}
              data-index={i}
              role="option"
              aria-selected={o.value === value}
              aria-disabled={o.disabled || undefined}
              onClick={() => !o.disabled && onPick(o)}
              onMouseMove={() => onHover(i)}
              className={cn(
                "flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-[13.5px] max-md:min-h-11",
                i === active && "bg-canvas",
                o.disabled && "cursor-not-allowed opacity-50",
              )}
            >
              <span className="min-w-0 flex-1 truncate">{o.label}</span>
              {o.hint && <span className="mono shrink-0 text-[12px] text-ink-4">{o.hint}</span>}
              {o.value === value && (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="shrink-0 text-action" aria-hidden="true">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              )}
            </div>
          </li>
        );
      })}
      {footer}
    </ul>
  );
}

function matches(o: Option, q: string) {
  const hay = `${o.label} ${o.hint ?? ""} ${o.keywords ?? ""}`.toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => hay.includes(w));
}

/** Type-to-filter picker (WAI-ARIA combobox with a listbox). Optional "Add …" row for values not in the list. */
export function Combobox({
  id,
  value,
  onChange,
  options,
  placeholder = "Search",
  emptyText = "No matches",
  invalid,
  describedBy,
  create,
  leading,
}: {
  id?: string;
  value: string;
  onChange: (value: string, option?: Option) => void;
  options: Option[];
  placeholder?: string;
  emptyText?: string;
  invalid?: boolean;
  describedBy?: string;
  /** Offer to add what was typed when nothing matches exactly. */
  create?: { label: (query: string) => string; onCreate: (query: string) => void };
  leading?: ReactNode;
}) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const listId = `${inputId}-list`;
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const selected = options.find((o) => o.value === value);
  const filtered = useMemo(() => (query ? options.filter((o) => matches(o, query)) : options), [options, query]);
  const q = query?.trim() ?? "";
  const canCreate = !!create && q.length > 1 && !options.some((o) => o.label.toLowerCase() === q.toLowerCase());
  const listRef = useAnchored(wrapRef, open);

  const pick = (o: Option) => {
    onChange(o.value, o);
    setQuery(null);
    setOpen(false);
  };
  const add = () => {
    create?.onCreate(q);
    setQuery(null);
    setOpen(false);
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    const count = filtered.length + (canCreate ? 1 : 0);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) setOpen(true);
      else if (count) setActive((a) => (a + (e.key === "ArrowDown" ? 1 : -1) + count) % count);
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      if (active < filtered.length) pick(filtered[active]);
      else if (canCreate) add();
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      setOpen(false);
      setQuery(null);
    }
  };

  return (
    <div ref={wrapRef} className={cn(FIELD, invalid ? "border-block" : "border-control")}>
      {leading}
      <input
        ref={inputRef}
        id={inputId}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && active < filtered.length ? `${listId}-${active}` : open && canCreate ? `${listId}-create` : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        autoComplete="off"
        value={query ?? selected?.label ?? ""}
        placeholder={placeholder}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          setQuery(null);
        }}
        onKeyDown={onKey}
        className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-[13.5px] text-ink outline-none placeholder:text-ink-5"
      />
      {value && !query ? (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Clear"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            onChange("");
            inputRef.current?.focus();
          }}
          className="flex size-6 items-center justify-center rounded-md text-ink-4 hover:bg-canvas hover:text-ink"
        >
          <IconClose size={12} />
        </button>
      ) : (
        <IconChevronDown size={14} className="shrink-0 text-ink-4" />
      )}
      {open && (
        <ListBox
          id={listId}
          listRef={listRef}
          options={filtered}
          active={active}
          value={value}
          onPick={pick}
          onHover={setActive}
          empty={emptyText}
          footer={
            canCreate ? (
              <li role="presentation">
                <div
                  id={`${listId}-create`}
                  role="option"
                  aria-selected={false}
                  onClick={add}
                  onMouseMove={() => setActive(filtered.length)}
                  className={cn("mt-1 flex min-h-9 cursor-pointer items-center gap-2 rounded-md border-t border-line-soft px-2.5 py-1.5 text-[13.5px] font-medium text-action max-md:min-h-11", active === filtered.length && "bg-canvas")}
                >
                  + {create!.label(q)}
                </div>
              </li>
            ) : undefined
          }
        />
      )}
    </div>
  );
}

/** Select-only combobox: a styled replacement for `<select>` with the same keyboard behaviour and type-ahead. */
export function Select({
  id,
  value,
  onChange,
  options,
  placeholder = "Choose",
  invalid,
  describedBy,
  className,
  disabled,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  placeholder?: string;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
  disabled?: boolean;
}) {
  const autoId = useId();
  const btnId = id ?? autoId;
  const listId = `${btnId}-list`;
  const btnRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const typed = useRef({ text: "", at: 0 });
  const selected = options.find((o) => o.value === value);
  const listRef = useAnchored(btnRef, open);

  const show = () => {
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };
  const pick = (o: Option) => {
    // Like a native select: choosing the current option is not a change.
    if (o.value !== value) onChange(o.value);
    setOpen(false);
    btnRef.current?.focus();
  };
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) show();
      else setActive((a) => (a + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length);
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      setActive(e.key === "Home" ? 0 : options.length - 1);
    } else if ((e.key === "Enter" || e.key === " ") && open) {
      e.preventDefault();
      if (options[active] && !options[active].disabled) pick(options[active]);
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      setOpen(false);
    } else if (e.key.length === 1 && /\S/.test(e.key)) {
      const t = Date.now();
      typed.current = { text: (t - typed.current.at < 700 ? typed.current.text : "") + e.key.toLowerCase(), at: t };
      const i = options.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text));
      if (i >= 0) {
        if (open) setActive(i);
        else if (options[i].value !== value) onChange(options[i].value);
      }
    }
  };

  return (
    <>
      <button
        ref={btnRef}
        id={btnId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : show())}
        onBlur={() => setOpen(false)}
        onKeyDown={onKey}
        className={cn(FIELD, "cursor-pointer disabled:cursor-not-allowed disabled:bg-subtle disabled:text-ink-4 focus:border-action focus:shadow-[0_0_0_3px_rgb(22_115_200/0.12)]", invalid ? "border-block" : "border-control", className)}
      >
        <span className={cn("min-w-0 flex-1 truncate", !selected && "text-ink-5")}>{selected?.label ?? placeholder}</span>
        {selected?.hint && <span className="mono shrink-0 text-[12px] text-ink-4">{selected.hint}</span>}
        <IconChevronDown size={14} className="shrink-0 text-ink-4" />
      </button>
      {open && <ListBox id={listId} listRef={listRef} options={options} active={active} value={value} onPick={pick} onHover={setActive} empty="Nothing to choose" />}
    </>
  );
}
