/** Shown at once while a document screen renders: the focus bar, the header band and the two panes. */
export default function Loading() {
  return (
    <div role="status" aria-busy="true" className="flex h-dvh flex-col bg-canvas">
      <div className="h-12 border-b border-line bg-panel max-md:h-14" />
      <div className="flex h-14 items-center gap-3 border-b border-line-soft bg-panel px-4">
        <span className="skeleton h-5 w-40 rounded" />
        <span className="skeleton h-5 w-20 rounded" />
      </div>
      <div className="grid min-h-0 flex-1 gap-3 p-3 lg:grid-cols-[minmax(0,1fr)_440px]">
        <span className="skeleton rounded-card" />
        <span className="skeleton rounded-card max-lg:hidden" />
      </div>
    </div>
  );
}
