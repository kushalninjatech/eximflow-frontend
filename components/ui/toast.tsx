"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useUiT } from "./i18n";
import { IconAlert, IconCheck, IconClose, IconInfo } from "./icons";
import m from "./motion.module.css";

export type ToastTone = "ok" | "block" | "info" | "warn";

interface ToastItem {
  id: number;
  text: string;
  description?: string;
  tone: ToastTone;
  action?: { label: string; onClick: () => void };
  undo?: () => void;
  duration: number;
}

export interface ToastOptions {
  tone?: ToastTone;
  description?: string;
  /** A follow-up action ("View", "Open shipment"). */
  action?: { label: string; onClick: () => void };
  /** Offer "Undo" with a visible countdown; called if the person undoes in time. */
  undo?: () => void;
  /** ms before it disappears (default 4.5 s, 8 s with undo). */
  duration?: number;
}

type Push = (text: string, opts?: ToastOptions) => number;

const ToastContext = createContext<Push>(() => 0);

/** `const toast = useToast(); toast("Archived 3 parties", { undo: restore })` */
export function useToast(): Push {
  return useContext(ToastContext);
}

/** Lifts the phone toast stack above a screen's fixed bar (e.g. the Approvals action bar) while it is mounted. */
export function useToastOffset(bottom: string) {
  useEffect(() => {
    const style = document.documentElement.style;
    style.setProperty("--toast-bottom", bottom);
    return () => {
      style.removeProperty("--toast-bottom");
    };
  }, [bottom]);
}

const ICON: Record<ToastTone, ReactNode> = {
  ok: <IconCheck size={14} className="text-ok" />,
  block: <IconAlert size={14} className="text-block" />,
  warn: <IconAlert size={14} className="text-warn" />,
  info: <IconInfo size={14} className="text-ai-cyan" />,
};

function ToastView({ t, onDismiss }: { t: ToastItem; onDismiss: (id: number) => void }) {
  const tr = useUiT();
  const [paused, setPaused] = useState(false);
  const left = useRef(t.duration);
  const started = useRef(0);
  useEffect(() => {
    if (paused) return;
    started.current = Date.now();
    const timer = setTimeout(() => onDismiss(t.id), left.current);
    return () => {
      clearTimeout(timer);
      left.current -= Date.now() - started.current;
    };
  }, [paused, t.id, onDismiss]);
  return (
    <div
      role={t.tone === "block" ? "alert" : "status"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={cn(m.toastIn, "pointer-events-auto relative flex w-[min(420px,calc(100vw-24px))] items-start gap-3 overflow-hidden rounded-[12px] bg-ink px-4 py-3 text-[13px] text-on-ink shadow-overlay")}
    >
      <span className="mt-0.5 shrink-0">{ICON[t.tone]}</span>
      <div className="min-w-0 flex-1">
        <div className="font-medium leading-5">{t.text}</div>
        {t.description && <div className="mt-0.5 text-[12.5px] leading-[18px] text-on-ink/70">{t.description}</div>}
      </div>
      {t.undo && (
        <button
          type="button"
          onClick={() => {
            t.undo?.();
            onDismiss(t.id);
          }}
          className="shrink-0 rounded-md px-2 py-0.5 text-[13px] font-semibold text-on-ink underline decoration-on-ink/40 underline-offset-2 hover:bg-on-ink/10 max-md:min-h-11 pointer-coarse:min-h-11"
        >
          {tr("toast.undo")}
        </button>
      )}
      {t.action && (
        <button
          type="button"
          onClick={() => {
            t.action?.onClick();
            onDismiss(t.id);
          }}
          className="shrink-0 rounded-md px-2 py-0.5 text-[13px] font-semibold text-on-ink underline decoration-on-ink/40 underline-offset-2 hover:bg-on-ink/10 max-md:min-h-11 pointer-coarse:min-h-11"
        >
          {t.action.label}
        </button>
      )}
      <button type="button" aria-label={tr("toast.dismiss")} onClick={() => onDismiss(t.id)} className="-me-1.5 -mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md text-on-ink/55 hover:bg-on-ink/10 hover:text-on-ink max-md:size-9">
        <IconClose size={12} />
      </button>
      {t.undo && <span aria-hidden="true" className={cn(m.toastBar, "absolute inset-x-0 bottom-0 h-0.5 bg-on-ink/35")} style={{ animationDuration: `${t.duration}ms`, animationPlayState: paused ? "paused" : "running" }} />}
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((x) => x.id !== id)), []);
  const push = useCallback<Push>((text, opts) => {
    const id = Date.now() + Math.random();
    const item: ToastItem = { id, text, description: opts?.description, tone: opts?.tone ?? "ok", action: opts?.action, undo: opts?.undo, duration: opts?.duration ?? (opts?.undo ? 8000 : 4500) };
    setToasts((list) => [...list.slice(-3), item]);
    return id;
  }, []);

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--toast-bottom,5rem)+env(safe-area-inset-bottom))] z-[150] flex flex-col items-center gap-2 px-3 md:bottom-6 md:items-end md:px-6">
        {toasts.map((t) => (
          <ToastView key={t.id} t={t} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}
