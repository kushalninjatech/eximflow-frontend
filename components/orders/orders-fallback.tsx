import { PageBody, PageHeader } from "@/components/shell/panel";
import { Skeleton } from "@/components/ui/primitives";

/** Server-rendered shell while the screen reads the URL (`?id=`). */
export function OrdersFallback() {
  return (
    <>
      <PageHeader title="Orders" meta="Requirements → quotations → POs and proforma invoices" />
      <PageBody>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[92px] rounded-card" />)}
        </div>
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-80 rounded-card" />
      </PageBody>
    </>
  );
}
