"use client";

// TPL-04 Template designer (P2)
// Full-screen work on a template's layout. The drag-and-drop designer comes later; until then this is the same
// source editor and live preview as TPL-02, with the room to see a whole page while editing.
import { useSearchParams } from "next/navigation";
import { FocusBar } from "@/components/shell/focus-shell";
import { ErrorPanel } from "@/components/patterns";
import { IconInfo } from "@/components/ui/icons";
import { useBuiltinTemplates, useTemplate, useTemplates, type ComposeDocType } from "@/lib/api/documents";
import { TemplateEditor } from "./template-screen";
import { useDocT, useTypeNames } from "./shared";

export function TemplateDesignerScreen({ type }: { type: ComposeDocType }) {
  const t = useDocT();
  const typeName = useTypeNames();
  const search = useSearchParams();
  const templates = useTemplates(type);
  const builtins = useBuiltinTemplates();
  const list = templates.items.filter((x) => !x.archived_at);
  const id = search.get("template") ?? list.find((x) => x.is_default)?.id ?? list[0]?.id ?? null;
  const tpl = useTemplate(id);
  const builtin = (builtins.data ?? []).find((b) => b.document_type_code === type) ?? null;
  const loading = templates.query.isLoading || (id && !tpl.data && !tpl.error) || (!id && !builtins.data);

  return (
    <div data-screen="TPL-04" className="flex min-h-dvh flex-col">
      <FocusBar title={t("designer.title", { type: typeName(type) })} subtitle={tpl.data?.name} doneHref={`/settings/templates/${type}${id ? `?template=${id}` : ""}`} />
      <p role="note" className="m-0 flex items-start gap-2 border-b border-line-soft bg-subtle px-4 py-2.5 text-[13px] leading-5 text-ink-3 md:px-5">
        <IconInfo size={15} className="mt-0.5 shrink-0 text-ink-4" />
        {t("designer.note")}
      </p>
      <main className="flex-1 bg-canvas p-3 md:p-4">
        {tpl.error ? <ErrorPanel error={tpl.error} onRetry={() => tpl.refetch()} /> : loading ? <span className="skeleton block h-[640px] rounded-card" /> : <TemplateEditor key={tpl.data?.id ?? "builtin"} type={type} template={tpl.data ?? null} builtin={tpl.data ? null : builtin} all={list} tall />}
      </main>
    </div>
  );
}
