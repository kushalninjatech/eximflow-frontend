"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { IconClose } from "./icons";

/** Native <dialog> wrapper: focus trap, Esc to close and backdrop come from the platform. */
export function Dialog({ open, onClose, title, children, className }: { open: boolean; onClose: () => void; title: string; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-label={title}
      className={cn("m-auto w-[min(560px,calc(100vw-24px))] rounded-panel border border-line bg-white p-0 text-ink shadow-lift backdrop:bg-ink/30", className)}
    >
      {open && (
        <div className="flex flex-col">
          <div className="flex items-center justify-between border-b border-line-soft px-5 py-3">
            <h2 className="m-0 text-[15px] font-semibold">{title}</h2>
            <button type="button" aria-label="Close" onClick={onClose} className="flex size-8 items-center justify-center rounded-control text-ink-4 hover:bg-canvas max-md:size-11">
              <IconClose size={14} />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

/** Right-hand side panel (full width on phones). */
export function Sheet({ open, onClose, title, children, width = 520 }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; width?: number }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80]">
      <button type="button" aria-label="Close panel" className="absolute inset-0 bg-ink/20" onClick={onClose} />
      <aside role="dialog" aria-modal="true" className="absolute inset-y-0 right-0 flex w-full animate-up flex-col bg-white shadow-lift md:inset-y-2 md:right-2 md:rounded-panel" style={{ maxWidth: width }}>
        <div className="flex items-center justify-between gap-3 border-b border-line-soft px-5 py-3">
          <div className="min-w-0 text-[15px] font-semibold">{title}</div>
          <button type="button" aria-label="Close" onClick={onClose} className="flex size-8 items-center justify-center rounded-control text-ink-4 hover:bg-canvas max-md:size-11">
            <IconClose size={14} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">{children}</div>
      </aside>
    </div>
  );
}
