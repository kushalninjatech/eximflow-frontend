import { Skeleton } from "@/components/ui/primitives";
import { getT } from "@/lib/i18n/server";

/** A tab's content while it loads (the record header stays in place above it). */
export default async function Loading() {
  const t = await getT("common");
  return (
    <div role="status" aria-label={t("states.loading")} className="flex flex-col gap-4">
      <Skeleton className="h-[120px] w-full" rounded="card" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-[260px] w-full" rounded="card" />
        <Skeleton className="h-[260px] w-full" rounded="card" />
      </div>
    </div>
  );
}
