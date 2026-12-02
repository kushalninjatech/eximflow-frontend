"use client";

import { useQuery } from "@tanstack/react-query";
import { etagOf } from "@/lib/api/core/etag";
import { opKey } from "@/lib/api/core/ops";
import { replaceIn, useSetupMutation } from "@/lib/api/setup/query";
import { numberingApi } from "./index";
import type { NumberingSeries, NumberingSeriesWrite } from "./logic";

export const numberingKeys = {
  all: ["numbering-series"] as const,
  list: () => opKey("list_numbering_series"),
  preview: (key: string) => opKey("preview_number", { path: { key } }),
};

export function useNumberingSeries() {
  return useQuery({ queryKey: numberingKeys.list(), queryFn: () => numberingApi().list() });
}

/** The server's next number for a series (what the next record will get). */
export function useNumberPreview(key: string | null | undefined) {
  return useQuery({ queryKey: numberingKeys.preview(key ?? ""), queryFn: () => numberingApi().preview(key!), enabled: !!key });
}

export function useSaveNumberingSeries() {
  return useSetupMutation({
    mutationFn: ({ series, body }: { series: NumberingSeries; body: NumberingSeriesWrite }) => numberingApi().put(series.key, body, series.version > 0 ? etagOf(series) : undefined),
    optimistic: [{ key: numberingKeys.list(), update: (old, { series, body }) => replaceIn<NumberingSeries>(old, { ...series, template: body.template, reset: body.reset ?? series.reset, next_value: body.next_value ?? series.next_value }, (s) => s.key) }],
    invalidate: () => [numberingKeys.all],
  });
}
