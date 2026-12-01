"use client";

import { useEffect } from "react";
import { ErrorScreen } from "@/components/shell/states";

/** ST-02 inside the shell: the sidebar and top bar stay, the page offers Try again. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return <ErrorScreen error={error} reset={reset} />;
}
