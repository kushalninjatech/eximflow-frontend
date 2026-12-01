import { PageHeader } from "@/components/shell/panel";
import { Skeleton } from "@/components/ui/primitives";

/** Server-rendered shell while the screen reads the URL (`?id=`). */
export function PartiesFallback() {
  return (
    <>
      <PageHeader title="Parties" meta="Everyone you trade with, and what you have learned about them" />
      <div className="flex flex-col gap-3 px-6 py-4 max-md:px-4">
        <Skeleton className="h-8 w-full max-w-xl" />
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-96 rounded-card" />
      </div>
    </>
  );
}
