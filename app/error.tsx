"use client";

import { useEffect } from "react";
import { ErrorScreen } from "@/components/shell/states";

/** ST-02 outside the shell. */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="min-h-dvh bg-canvas">
      <ErrorScreen error={error} reset={reset} />
    </main>
  );
}
