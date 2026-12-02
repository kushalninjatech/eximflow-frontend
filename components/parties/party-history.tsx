"use client";

// PTY-03k History — every change to the party, its contacts, addresses, bank accounts (masked) and document
// rules, by people, AI or the system (W-06 on the party subject). AI changes link to their run.
import { HistoryList } from "@/components/patterns";
import type { PartyDetail } from "@/lib/api/parties";
import { Section, usePartiesT } from "./shared";

export function PartyHistory({ party }: { party: PartyDetail }) {
  const t = usePartiesT();
  return (
    <Section title={t("tabs.history")} description={t("history.description")}>
      <div className="p-4 md:p-5">
        <HistoryList subject={{ type: "party", id: party.id }} />
      </div>
    </Section>
  );
}
