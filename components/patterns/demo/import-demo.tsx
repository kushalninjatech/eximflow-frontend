"use client";

// IMX-02 Import wizard — reference implementation (in a module it lives in the focus layout).
import { ImportWizard } from "../import/import-wizard";

export function ImportDemo() {
  return <ImportWizard closeHref="/ui/patterns/list" resultHref={() => "/ui/patterns/list"} className="min-h-0 flex-1 rounded-b-panel" />;
}
