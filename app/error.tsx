"use client";

import { useEffect } from "react";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main role="alert" className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="m-0 text-[18px] font-semibold">Something went wrong on this page</h1>
      <p className="m-0 max-w-sm text-[13.5px] text-ink-3">Your data is safe. Try again, and if it keeps happening, tell us what you were doing.</p>
      {error.digest && <p className="mono m-0 text-[12px] text-ink-5">Ref {error.digest}</p>}
      <button type="button" onClick={reset} className="press h-9 rounded-[9px] bg-ink px-4 text-[13.5px] font-medium text-white">
        Try again
      </button>
    </main>
  );
}
