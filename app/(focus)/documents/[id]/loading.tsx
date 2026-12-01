/** Shown at once on navigation while the document review renders on the server. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading document" className="flex min-h-screen flex-col gap-2 bg-[#111113] p-2 min-[1100px]:h-screen">
      <div className="h-14" />
      <div className="flex min-h-0 flex-1 flex-wrap gap-2 min-[1100px]:flex-nowrap">
        <div className="min-h-[420px] flex-[1_1_560px] animate-pulse rounded-panel bg-[#1a1a1d]" />
        <div className="min-h-[420px] flex-[1_1_480px] animate-pulse rounded-panel bg-[#1f1f23] min-[1100px]:max-w-[620px]" />
      </div>
    </div>
  );
}
