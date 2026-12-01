import { PageBody } from "@/components/shell/panel";
import { Skeleton } from "@/components/ui/primitives";

/** Shown at once on navigation while the shipment file renders on the server. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading shipment">
      <div className="flex min-h-[52px] items-center gap-3 border-b border-line-soft px-4 py-2.5 md:px-6">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-4 w-56 max-md:hidden" />
      </div>
      <PageBody>
        <Skeleton className="h-24 w-full rounded-card" />
        <div className="grid gap-4 shell:grid-cols-[1fr_340px]">
          <Skeleton className="h-[420px] rounded-card" />
          <Skeleton className="h-[420px] rounded-card max-shell:hidden" />
        </div>
      </PageBody>
    </div>
  );
}
