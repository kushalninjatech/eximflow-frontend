"use client";

// Saving a party with If-Match from the loaded version; a 412 opens the field-by-field compare (W-05).
import { useMemo } from "react";
import { useRecordWrite, type ConflictField } from "@/components/patterns";
import { versionOf } from "@/lib/api/core/etag";
import { useReloadParty, useUpdateParty, type Party, type PartyDetail, type PartyRole, type PartyUpdate } from "@/lib/api/parties";
import { usePartiesT } from "./shared";

export function usePartyWrite(party: PartyDetail | undefined) {
  const t = usePartiesT();
  const update = useUpdateParty(party?.id ?? "");
  const reload = useReloadParty(party?.id ?? "");
  const fields = useMemo<ConflictField[]>(
    () => [
      { key: "legal_name", label: t("fields.legalName") },
      { key: "display_name", label: t("fields.displayName") },
      { key: "roles", label: t("fields.roles"), format: (v) => ((v as PartyRole[] | null) ?? []).map((r) => t(`roles.${r}`)).join(", ") },
      { key: "country", label: t("fields.country") },
      { key: "tax_ids", label: t("form.sections.registrations"), format: (v) => ((v as { type: string; value: string }[] | null) ?? []).map((x) => `${x.type} ${x.value}`).join(", ") },
      { key: "website", label: t("fields.website") },
      { key: "email_domains", label: t("fields.emailDomains"), format: (v) => ((v as string[] | null) ?? []).join(", ") },
      { key: "default_currency", label: t("fields.currency") },
      { key: "default_incoterm", label: t("fields.incoterm") },
      { key: "default_incoterm_place", label: t("fields.incotermPlace") },
      { key: "payment_terms_days", label: t("fields.paymentTerms") },
      { key: "preferred_channel", label: t("fields.channel") },
      { key: "language", label: t("fields.language") },
      { key: "notes", label: t("fields.notes") },
      { key: "credit_limit_amount", label: t("fields.creditLimit") },
      { key: "credit_limit_currency", label: t("fields.creditLimitCurrency") },
      { key: "is_active", label: t("fields.active") },
    ],
    [t],
  );
  return useRecordWrite<Party>({
    record: party,
    noun: t("record.noun"),
    fields,
    save: (patch, ifMatch) => update.mutateAsync({ patch: patch as PartyUpdate, version: versionOf(ifMatch) ?? party?.version ?? 0 }),
    reload,
  });
}
