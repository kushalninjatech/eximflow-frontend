"use client";

/** Render any print data with its kind's layout, in a document language and on a paper size. */
import { useMemo } from "react";
import { docContext, type DocLang } from "@/lib/print/i18n";
import { registryEntry } from "@/lib/print/registry";
import type { Paper, PrintData, PrintKind } from "@/lib/print/types";
import type { LayoutProps } from "./layouts/shared";

export function PrintDocument({ data, lang, paper, id, firstPageOnly, onPages }: { data: PrintData; lang: DocLang; paper: Paper; id: string; firstPageOnly?: boolean; onPages?: (count: number) => void }) {
  const ctx = useMemo(() => docContext(lang), [lang]);
  const { Component } = registryEntry(data.kind);
  const Layout = Component as unknown as React.ComponentType<LayoutProps<PrintKind>>;
  return <Layout data={data as LayoutProps<PrintKind>["data"]} ctx={ctx} paper={paper} measureKey={`${data.kind}:${id}:${lang}:${paper}`} firstPageOnly={firstPageOnly} onPages={onPages} />;
}
