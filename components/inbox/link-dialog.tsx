"use client";

import { useId, useState } from "react";
import { useLinkTargets, useLinkThread, type LinkTarget, type ThreadDetail } from "@/lib/api/inbox/legacy";
import { cn } from "@/lib/cn";
import { Dialog } from "@/components/ui/overlay";
import { IconCheck, IconSearch } from "@/components/ui/icons";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";

/** "Link to…": attach the thread to a shipment or an order. */
export function LinkDialog({ thread, open, onClose }: { thread: ThreadDetail; open: boolean; onClose: () => void }) {
  const [q, setQ] = useState("");
  const targets = useLinkTargets(q, open);
  const link = useLinkThread();
  const toast = useToast();
  const inputId = useId();

  const pick = (target: LinkTarget) =>
    link.mutate(
      { id: thread.id, target },
      {
        onSuccess: () => {
          toast(`Linked to ${target.label}`);
          onClose();
        },
        onError: () => toast("Couldn’t link this thread. Try again.", { tone: "block" }),
      },
    );

  const groups = (["shipment", "order"] as const)
    .map((kind) => ({ kind, items: targets.data?.filter((t) => t.kind === kind) ?? [] }))
    .filter((g) => g.items.length > 0);

  return (
    <Dialog open={open} onClose={onClose} title={thread.link ? "Change link" : "Link to a shipment or order"}>
      <div className="flex flex-col gap-3 p-5">
        <label htmlFor={inputId} className="flex h-9 items-center gap-2 rounded-control border border-control px-3 text-ink-4 focus-within:border-action">
          <IconSearch size={14} />
          <span className="sr-only">Search shipments and orders</span>
          <input
            id={inputId}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by reference, buyer or product"
            className="min-w-0 flex-1 border-0 bg-transparent text-[13.5px] text-ink outline-none"
          />
        </label>
        <div className="max-h-[52vh] overflow-auto">
          {targets.isError ? (
            <ErrorState error={targets.error} onRetry={() => targets.refetch()} />
          ) : targets.isLoading ? (
            <div className="flex flex-col gap-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div>
          ) : groups.length === 0 ? (
            <EmptyState title="No matches">Try a shipment reference like EXP-0418 or a buyer name.</EmptyState>
          ) : (
            groups.map((g) => (
              <div key={g.kind} className="mb-3 last:mb-0">
                <h3 className="m-0 mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.03em] text-ink-4">{g.kind === "shipment" ? "Shipments" : "Orders"}</h3>
                <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                  {g.items.map((t) => {
                    const current = thread.link?.id === t.id && thread.link.kind === t.kind;
                    return (
                      <li key={`${t.kind}-${t.id}`}>
                        <button
                          type="button"
                          disabled={current || link.isPending}
                          onClick={() => pick(t)}
                          className={cn(
                            "press flex min-h-11 w-full items-center gap-3 rounded-[10px] border px-3 py-2 text-left",
                            current ? "border-action bg-action-tint" : "border-hairline bg-white hover:bg-subtle",
                          )}
                        >
                          <span className="min-w-0 flex-1">
                            <span className="mono block text-[13px] font-medium">{t.label}</span>
                            <span className="block truncate text-[12.5px] text-ink-4">{t.line}</span>
                          </span>
                          {current && (
                            <span className="flex items-center gap-1 text-[12px] font-medium text-action">
                              <IconCheck size={13} /> Linked
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
        </div>
      </div>
    </Dialog>
  );
}
