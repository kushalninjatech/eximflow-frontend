"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

interface Toast {
  id: number;
  text: string;
  tone: "ok" | "block" | "info";
  action?: { label: string; onClick: () => void };
}

type Push = (text: string, opts?: { tone?: Toast["tone"]; action?: Toast["action"] }) => void;

const ToastContext = createContext<Push>(() => {});

/** `const toast = useToast(); toast("Sent for you")` */
export function useToast(): Push {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback<Push>((text, opts) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, tone: opts?.tone ?? "ok", action: opts?.action }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-[100] flex flex-col items-center gap-2 px-4 md:bottom-6">
        {toasts.map((t) => (
          <div key={t.id} role="status" className="pointer-events-auto flex animate-up items-center gap-3 rounded-[10px] bg-ink px-4 py-2.5 text-[13px] text-white shadow-lift">
            <span className={cn("size-2 rounded-full", t.tone === "ok" ? "bg-[#22c55e]" : t.tone === "block" ? "bg-block" : "bg-ai-cyan")} />
            {t.text}
            {t.action && (
              <button type="button" onClick={t.action.onClick} className="ml-1 font-semibold text-ai-cyan hover:underline">
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
