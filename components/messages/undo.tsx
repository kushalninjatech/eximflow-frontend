"use client";

// Undo windows of messages sent from this tab (the communication log doesn't carry `undo_until`), and the
// "Sending in 0:24 · Undo" chip shown next to a queued message.
import { useSyncExternalStore } from "react";
import { useT } from "@/lib/i18n";
import { useNow } from "@/lib/use-now";
import { useErrorText } from "@/lib/i18n/errors";
import { Button, useToast } from "@/components/ui";
import { IconUndo } from "@/components/ui/icons";
import { useUndoSend } from "@/lib/api/messages/hooks";

let windows = new Map<string, string>();
const listeners = new Set<() => void>();

export function rememberUndo(outboxItemId: string, undoUntil: string | null | undefined): void {
  if (!undoUntil) return;
  windows = new Map(windows).set(outboxItemId, undoUntil);
  listeners.forEach((l) => l());
}

function useUndoUntil(outboxItemId: string | null): string | null {
  const map = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => windows,
    () => windows,
  );
  return outboxItemId ? (map.get(outboxItemId) ?? null) : null;
}

/** "Sending in 0:24 · Undo" while the window is open; nothing after. */
export function UndoChip({ outboxItemId, status }: { outboxItemId: string | null; status: string | null }) {
  const t = useT("inbox");
  const toast = useToast();
  const errorText = useErrorText();
  const until = useUndoUntil(outboxItemId);
  const now = useNow(1000);
  const undo = useUndoSend();
  if (!outboxItemId || (status !== "queued" && status !== "scheduled")) return null;
  const left = until ? Date.parse(until) - now : null;
  if (left !== null && left <= 0) return null;
  const secs = left === null ? null : Math.ceil(left / 1000);
  return (
    <span className="inline-flex items-center gap-2 text-[12px] text-ink-3">
      {secs !== null && <span className="tabular" aria-live="off">{t("undo.sendingIn", { time: `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}` })}</span>}
      <Button
        size="sm"
        variant="secondary"
        icon={<IconUndo size={12} />}
        loading={undo.isPending}
        onClick={() =>
          undo.mutate(outboxItemId, {
            onSuccess: () => toast(t("undo.done"), { tone: "ok" }),
            onError: (e) => toast(errorText(e), { tone: "block" }),
          })
        }
      >
        {t("undo.button")}
      </Button>
    </span>
  );
}
