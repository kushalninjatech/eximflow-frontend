"use client";

// AI-07 Learned facts (full page) — what the AI learned, grouped by what it is about, to confirm or reject.
import { useRouter, useSearchParams } from "next/navigation";
import { useAiEnabled } from "@/lib/api/me";
import type { MemoryScope, MemoryStatus } from "@/lib/api/memory";
import { PageBody, PageHeader } from "@/components/shell/panel";
import { AiOffState } from "../ai-off";
import { useAiT } from "../shared";
import { MemoryReview } from "./memory-review";

const STATUSES = ["proposed", "confirmed", "rejected", "expired", "all"];
const SCOPES = ["all", "party", "product", "lane", "tenant", "user"];

export function MemoryScreen() {
  const { t } = useAiT();
  const ai = useAiEnabled();
  const params = useSearchParams();
  const router = useRouter();
  const status = (STATUSES.includes(params.get("status") ?? "") ? params.get("status") : "proposed") as MemoryStatus | "all";
  const scope = (SCOPES.includes(params.get("scope") ?? "") ? params.get("scope") : "all") as MemoryScope | "all";
  const set = (k: string, v: string, dflt: string) => {
    const url = new URLSearchParams(params.toString());
    if (v === dflt) url.delete(k);
    else url.set(k, v);
    router.replace(`/ai/memory${url.toString() ? `?${url}` : ""}`, { scroll: false });
  };
  if (!ai.loading && !ai.enabled)
    return (
      <div data-screen="AI-07">
        <PageHeader title={t("memory.title")} />
        <AiOffState feature={t("memory.title")} reason={ai.reason} manual={t("memory.manualWay")} links={[{ href: "/parties", label: t("memory.manualParties") }]} />
      </div>
    );
  return (
    <div data-screen="AI-07">
      <PageHeader title={t("memory.title")} meta={t("memory.subtitle")} />
      <PageBody width="narrow">
        <MemoryReview status={status} scope={scope} onStatus={(s) => set("status", s, "proposed")} onScope={(s) => set("scope", s, "all")} />
      </PageBody>
    </div>
  );
}
