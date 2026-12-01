"use client";

// Attention toasts for Home and work and the Inbox: only things that need a person (a held conversation, a task
// reminder for me, a broken promise). Registered while one of these screens is open.
import { useEffect, useRef } from "react";
import { useT } from "@/lib/i18n";
import { registerStreamAttention } from "@/lib/api/stream/registry";
import { useMeId } from "@/lib/api/operations/hooks";

export function useHomeAttention(): void {
  const t = useT("home");
  const meId = useMeId();
  const ref = useRef({ t, meId });
  useEffect(() => {
    ref.current = { t, meId };
  }, [t, meId]);
  useEffect(() => {
    const offs = [
      registerStreamAttention("inbox.thread_held", (e) => ({ text: ref.current.t("attention.held"), tone: "block", href: e.subject_id ? `/inbox?thread=${e.subject_id}` : "/inbox?filter=risk" })),
      registerStreamAttention("task.reminder_due", (e) => {
        if (e.payload.recipient_id && e.payload.recipient_id !== ref.current.meId) return null;
        const title = typeof e.payload.title === "string" ? e.payload.title : "";
        return { text: ref.current.t("attention.reminder", { title }), tone: "info", href: e.subject_id ? `/tasks?task=${e.subject_id}` : "/tasks" };
      }),
      registerStreamAttention("inbox.commitment_overdue", (e) => ({ text: ref.current.t("attention.promiseLate"), tone: "block", href: e.subject_id ? `/inbox?thread=${e.subject_id}` : "/inbox" })),
    ];
    return () => offs.forEach((off) => off());
  }, []);
}
