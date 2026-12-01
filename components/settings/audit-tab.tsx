"use client";

import Link from "next/link";
import { useDeferredValue, useState } from "react";
import { errorMessage } from "@/lib/api/core";
import { useAuditLog, useRequestExport, type AuditActor, type AuditEntry } from "@/lib/api/settings";
import { formatDate, formatTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { SearchField } from "@/components/search/find";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, Segmented, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { SectionHead } from "./form";

const ACTOR: Record<AuditActor, { label: string; className: string }> = {
  ai: { label: "AI", className: "bg-[#e3f8fb] text-[#0b6577]" },
  person: { label: "Person", className: "bg-canvas text-ink-2" },
  system: { label: "System", className: "bg-action-tint text-[#0369a1]" },
};

const FILTERS: { key: AuditActor | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "ai", label: "AI" },
  { key: "person", label: "People" },
  { key: "system", label: "System" },
];

function when(iso: string): string {
  const sameDay = formatDate(iso) === formatDate(new Date().toISOString());
  return sameDay ? formatTime(iso) : `${formatDate(iso)} ${formatTime(iso)}`;
}

function ActorChip({ a }: { a: AuditEntry }) {
  const meta = ACTOR[a.actor];
  return (
    <span className={cn("inline-block whitespace-nowrap rounded-[10px] px-2 py-0.5 text-[12px] font-semibold", meta.className)}>
      {a.actor === "person" && a.actor_name ? a.actor_name : meta.label}
    </span>
  );
}

function ShipmentRef({ value }: { value: string | null }) {
  if (!value) return <span className="text-ink-5">—</span>;
  return (
    <Link href={`/shipments/${value}`} className="mono">
      {value}
    </Link>
  );
}

export function AuditTab() {
  const [actor, setActor] = useState<AuditActor | "all">("all");
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query);
  const log = useAuditLog(actor, q);
  const exp = useRequestExport();
  const toast = useToast();
  const rows = log.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <section className="flex flex-col gap-3.5">
      <SectionHead
        title="Audit log"
        description="Every action, by a person or by AI, with who approved it."
        actions={
          <Button
            variant="secondary"
            size="lg"
            className="max-md:h-11"
            disabled={exp.isPending}
            onClick={() =>
              exp.mutate("audit", {
                onSuccess: () => toast("Export requested — we'll email a link"),
                onError: (e) => toast(errorMessage(e), { tone: "block" }),
              })
            }
          >
            Export CSV
          </Button>
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <Segmented label="Filter by who acted" items={FILTERS} value={actor} onChange={setActor} />
        <SearchField value={query} onChange={setQuery} placeholder="Search actor, action or shipment" label="Search audit log" className="w-full md:w-[280px]" />
      </div>

      {log.isError ? (
        <ErrorState error={log.error} onRetry={() => log.refetch()} />
      ) : log.isLoading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-10" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        q.trim() ? (
          <EmptyState title={`Nothing in the log matches “${q.trim()}”`}>Search looks at who acted, what they did, the shipment and who approved it.</EmptyState>
        ) : (
          <EmptyState title="Nothing logged yet">Actions show up here as soon as someone, or AI, does something.</EmptyState>
        )
      ) : (
        <>
          <div className="overflow-x-auto rounded-card border border-hairline max-md:hidden">
            <table className="w-full min-w-[760px] border-collapse text-[13px]">
              <thead>
                <tr className="bg-subtle text-left text-ink-4">
                  <th scope="col" className="px-4 py-[9px] font-medium">Time</th>
                  <th scope="col" className="px-3 py-[9px] font-medium">Actor</th>
                  <th scope="col" className="px-3 py-[9px] font-medium">Action</th>
                  <th scope="col" className="px-3 py-[9px] font-medium">Shipment</th>
                  <th scope="col" className="px-4 py-[9px] font-medium">Approved by</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => (
                  <tr key={a.id} className="border-t border-canvas">
                    <td className="mono whitespace-nowrap px-4 py-2.5 text-ink-4">
                      <time dateTime={a.at}>{when(a.at)}</time>
                    </td>
                    <td className="px-3 py-2.5"><ActorChip a={a} /></td>
                    <td className="px-3 py-2.5">{a.action}</td>
                    <td className="px-3 py-2.5"><ShipmentRef value={a.shipment_ref} /></td>
                    <td className="px-4 py-2.5 text-ink-3">{a.approved_by ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="m-0 flex list-none flex-col gap-2 p-0 md:hidden">
            {rows.map((a) => (
              <li key={a.id} className="flex flex-col gap-1 rounded-[10px] border border-hairline px-3 py-2.5 text-[13px]">
                <span className="flex items-center justify-between gap-2">
                  <ActorChip a={a} />
                  <time dateTime={a.at} className="mono text-[12px] text-ink-4">{when(a.at)}</time>
                </span>
                <span>{a.action}</span>
                <span className="text-[12px] text-ink-4">
                  <ShipmentRef value={a.shipment_ref} /> · {a.approved_by ?? "No approval needed"}
                </span>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between gap-3 text-[12.5px] text-ink-4">
            <span>
              Showing {rows.length} {rows.length === 1 ? "entry" : "entries"}
              {q.trim() && <> matching “{q.trim()}”</>}
            </span>
            {log.hasNextPage ? (
              <Button variant="secondary" className="max-md:h-11" disabled={log.isFetchingNextPage} onClick={() => log.fetchNextPage()}>
                {log.isFetchingNextPage ? "Loading…" : "Load more"}
              </Button>
            ) : (
              <span>That’s everything</span>
            )}
          </div>
        </>
      )}
    </section>
  );
}
