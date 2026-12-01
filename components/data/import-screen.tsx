"use client";

// IMX-02 Import from Excel: F0 patterns' wizard (template → upload → match columns → fix rows → confirm) on the imports domain.
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { registerSetupDomains } from "@/lib/api/setup";
import type { ImportKind } from "@/lib/api/data-imports";
import { ImportWizard } from "@/components/patterns";

registerSetupDomains();

const KINDS: ImportKind[] = ["parties", "products", "contacts"];
const LIST: Record<ImportKind, string> = { parties: "/parties", products: "/products", contacts: "/parties" };

/** Only same-site paths may be a return target. */
function safeReturn(v: string | null): string | null {
  return v && v.startsWith("/") && !v.startsWith("//") ? v : null;
}

export function ImportScreen() {
  const params = useSearchParams();
  const client = useQueryClient();
  const kind = params.get("kind") as ImportKind | null;
  const back = safeReturn(params.get("return")) ?? "/settings/data";
  return (
    <div data-screen="IMX-02">
      <ImportWizard
        kind={kind && KINDS.includes(kind) ? kind : undefined}
        kinds={KINDS}
        closeHref={back}
        resultHref={(k) => LIST[k]}
        onDone={() => {
          void client.invalidateQueries({ queryKey: ["imports"] });
          void client.invalidateQueries({ queryKey: ["onboarding"] });
        }}
      />
    </div>
  );
}
