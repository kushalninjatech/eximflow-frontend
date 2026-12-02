"use client";

import { useQuery } from "@tanstack/react-query";
import { etagFor } from "@/lib/api/core/etag";
import { opKey } from "@/lib/api/core/ops";
import { useCursorList } from "@/lib/api/core/pagination";
import { replaceIn, useSetupMutation } from "@/lib/api/setup/query";
import type { ImportRowPage, ImportRowQuery } from "./api";
import { importsApi } from "./index";
import type { ColumnChoice, ImportKind, ImportRecord, ImportRow } from "./logic";

export const importKeys = {
  all: ["imports"] as const,
  list: () => [...opKey("list_imports"), "infinite"] as const,
  detail: (id: string) => opKey("get_import", { path: { import_id: id } }),
  template: (kind: ImportKind) => opKey("get_import_template", { path: { kind } }),
  rows: (id: string, query: ImportRowQuery = {}) => [...opKey("list_import_rows", { path: { import_id: id }, query }), "infinite"] as const,
};

/** IMX-01 history, newest first. */
export function useImports() {
  return useCursorList<ImportRecord, { items: ImportRecord[]; next_cursor?: string | null }>({ queryKey: importKeys.list(), fetchPage: (cursor) => importsApi().list({ cursor }) });
}

export function useImport(id: string | null | undefined) {
  return useQuery({ queryKey: importKeys.detail(id ?? ""), queryFn: () => importsApi().get(id!), enabled: !!id });
}

export function useImportTemplate(kind: ImportKind | null | undefined) {
  return useQuery({ queryKey: importKeys.template(kind ?? "parties"), queryFn: () => importsApi().template(kind!), enabled: !!kind, staleTime: Infinity });
}

/** Rows of an import, filtered by status (the "fix invalid rows" grid uses `status: "invalid"`). */
export function useImportRows(id: string | null | undefined, query: ImportRowQuery = {}) {
  return useCursorList<ImportRow, ImportRowPage>({ queryKey: importKeys.rows(id ?? "", query), fetchPage: (cursor) => importsApi().rows(id!, { ...query, cursor, limit: 100 }), enabled: !!id });
}

export function useUploadImport() {
  return useSetupMutation({ mutationFn: ({ file, kind }: { file: Blob & { name?: string }; kind: ImportKind }) => importsApi().upload(file, kind), invalidate: () => [importKeys.all] });
}

export function useConfirmMapping() {
  return useSetupMutation({ mutationFn: ({ id, columns }: { id: string; columns: ColumnChoice[] }) => importsApi().confirmMapping(id, columns), invalidate: (v) => [importKeys.detail(v.id), ["imports", "list_import_rows"]] });
}

/** Fix one row: the grid shows the typed values at once; the server's re-validation replaces them. */
export function useFixImportRow() {
  return useSetupMutation({
    mutationFn: ({ id, row, values }: { id: string; row: ImportRow; values: Record<string, string | null> }) => importsApi().updateRow(id, row.row_number, values, etagFor(row.version)),
    optimistic: [
      {
        key: ["imports", "list_import_rows"],
        update: (old, { row, values }) => replaceIn<ImportRow>(old, { ...row, values: { ...row.values, ...Object.fromEntries(Object.entries(values).filter((e): e is [string, string] => e[1] !== null)) } }, (r) => String(r.row_number)),
      },
    ],
    invalidate: (v) => [importKeys.detail(v.id), ["imports", "list_import_rows"]],
  });
}

export function useConfirmImport() {
  return useSetupMutation({
    mutationFn: (rec: ImportRecord) => importsApi().confirm(rec.id),
    // The new parties/products/contacts appear in their lists.
    invalidate: (rec) => [importKeys.all, [rec.kind], ...(rec.kind === "contacts" ? [["parties"]] : [])],
  });
}
