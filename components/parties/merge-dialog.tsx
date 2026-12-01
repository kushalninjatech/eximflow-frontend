"use client";

// PTY-09 Merge duplicates — pick the record that stays, choose field by field which value wins; roles, ids and
// email domains are combined, contacts, addresses, bank accounts and open work move over, the duplicate is archived.
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Button, Callout, Dialog, DialogBody, PartyPicker, RadioGroup, Skeleton, useToast } from "@/components/ui";
import { NotStated } from "@/components/patterns";
import { useErrorText } from "@/lib/i18n/errors";
import { useMergeParties, useParty, usePartyActor, type MergeableField, type Party } from "@/lib/api/parties";
import { compareForMerge, conflictingTaxIds, defaultTakeFromDuplicate, mergeRefusal, mergedParty, partyName } from "@/lib/api/parties/logic";
import { usePartiesT, type PartiesT } from "./shared";

const FIELD_KEY: Record<MergeableField, Parameters<PartiesT>[0]> = {
  legal_name: "fields.legalName",
  display_name: "fields.displayName",
  website: "fields.website",
  default_currency: "fields.currency",
  default_incoterm: "fields.incoterm",
  default_incoterm_place: "fields.incotermPlace",
  payment_terms_days: "fields.paymentTerms",
  preferred_channel: "fields.channel",
  language: "fields.language",
  notes: "fields.notes",
};

function show(v: unknown) {
  return v === null || v === undefined || v === "" ? <NotStated /> : <span className="break-words">{String(v)}</span>;
}

export function MergeDialog({ open, onClose, survivorId, duplicateId }: { open: boolean; onClose: () => void; survivorId: string; duplicateId?: string }) {
  const t = usePartiesT();
  const toast = useToast();
  const router = useRouter();
  const errorText = useErrorText();
  const actor = usePartyActor();
  const merge = useMergeParties();
  const [otherId, setOtherId] = useState(duplicateId ?? "");
  const [keep, setKeep] = useState<"a" | "b">("a");
  const a = useParty(survivorId);
  const b = useParty(otherId || null);
  const survivor = (keep === "a" ? a.data : b.data) as Party | undefined;
  const duplicate = (keep === "a" ? b.data : a.data) as Party | undefined;
  const rows = useMemo(() => (survivor && duplicate ? compareForMerge(survivor, duplicate) : []), [survivor, duplicate]);
  const [take, setTake] = useState<Set<MergeableField> | null>(null);
  const picks = take ?? new Set(defaultTakeFromDuplicate(rows));
  const preview = survivor && duplicate ? mergedParty(survivor, duplicate, [...picks]) : null;
  const refusal = survivor && duplicate && actor ? mergeRefusal(duplicate, survivor, actor) : null;
  const clashes = survivor && duplicate ? conflictingTaxIds(survivor, duplicate) : [];

  const run = async () => {
    if (!survivor || !duplicate || refusal) return;
    try {
      const r = await merge.mutateAsync({ partyId: duplicate.id, body: { into_party_id: survivor.id, take_from_duplicate: [...picks] } });
      toast(t("merge.done", { contacts: r.contacts_moved, records: r.repointed.reduce((s, d) => s + d.count, 0) }), { tone: "ok" });
      onClose();
      router.push(`/parties/${survivor.id}`);
    } catch (err) {
      toast(errorText(err), { tone: "block" });
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={t("merge.title")}
      description={t("merge.description")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("form.cancel")}
          </Button>
          <Button variant="primary" loading={merge.isPending} disabled={!survivor || !duplicate || !!refusal} onClick={() => void run()}>
            {survivor && duplicate ? t("merge.submit", { from: partyName(duplicate), into: partyName(survivor) }) : t("merge.submitEmpty")}
          </Button>
        </>
      }
    >
      <DialogBody className="flex flex-col gap-4" >
      <div data-screen="PTY-09" className="flex flex-col gap-4">
        {!duplicateId && (
          <PartyPicker label={t("merge.pickDuplicate")} value={otherId} allowCreate={false} onChange={(v) => setOtherId(v)} />
        )}
        {a.isLoading || (otherId && b.isLoading) ? (
          <Skeleton className="h-40" />
        ) : a.data && b.data ? (
          <>
            <RadioGroup
              label={t("merge.keep")}
              variant="cards"
              value={keep}
              onChange={(v) => {
                setKeep(v);
                setTake(null);
              }}
              options={[
                { value: "a", label: partyName(a.data), description: `${a.data.legal_name} · ${t("merge.created", { date: a.data.created_at.slice(0, 10) })}` },
                { value: "b", label: partyName(b.data), description: `${b.data.legal_name} · ${t("merge.created", { date: b.data.created_at.slice(0, 10) })}` },
              ]}
            />
            {refusal && <Callout tone="block">{t(`merge.refusals.${refusal}`)}</Callout>}
            {clashes.length > 0 && <Callout tone="warn">{t("merge.taxClash", { types: clashes.join(", ") })}</Callout>}
            <div className="overflow-x-auto rounded-card border border-hairline">
              <table className="w-full min-w-[520px] border-collapse text-[13px]">
                <caption className="sr-only">{t("merge.fieldsCaption")}</caption>
                <thead>
                  <tr className="bg-subtle text-[11.5px] uppercase tracking-[0.05em] text-ink-4">
                    <th scope="col" className="px-3 py-2 text-start font-medium">
                      {t("merge.field")}
                    </th>
                    <th scope="col" className="px-3 py-2 text-start font-medium">
                      {t("merge.keeps")}
                    </th>
                    <th scope="col" className="px-3 py-2 text-start font-medium">
                      {t("merge.from")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows
                    .filter((r) => r.conflict || r.fillFromDuplicate)
                    .map((r) => {
                      const fromDup = picks.has(r.field);
                      const set = (v: boolean) => {
                        const next = new Set(picks);
                        if (v) next.add(r.field);
                        else next.delete(r.field);
                        setTake(next);
                      };
                      return (
                        <tr key={r.field} className="border-t border-line-soft align-top">
                          <th scope="row" className="px-3 py-2.5 text-start font-medium text-ink-2">
                            {t(FIELD_KEY[r.field])}
                          </th>
                          <td className="px-3 py-2.5">
                            <label className="flex cursor-pointer items-start gap-2">
                              <input type="radio" name={`m-${r.field}`} checked={!fromDup} onChange={() => set(false)} className="mt-1 accent-action" />
                              {show(r.survivor)}
                            </label>
                          </td>
                          <td className="px-3 py-2.5">
                            <label className="flex cursor-pointer items-start gap-2">
                              <input type="radio" name={`m-${r.field}`} checked={fromDup} onChange={() => set(true)} className="mt-1 accent-action" />
                              {show(r.duplicate)}
                            </label>
                          </td>
                        </tr>
                      );
                    })}
                  {rows.every((r) => !r.conflict && !r.fillFromDuplicate) && (
                    <tr>
                      <td colSpan={3} className="px-3 py-3 text-ink-4">
                        {t("merge.noDifferences")}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {preview && (
              <div className="rounded-card border border-hairline bg-subtle px-3.5 py-3 text-[13px] text-ink-3">
                <p className="m-0 font-medium text-ink">{t("merge.combined")}</p>
                <p className="m-0 mt-1">{t("merge.combinedRoles", { roles: preview.roles.map((r) => t(`roles.${r}`)).join(", ") })}</p>
                <p className="m-0">{t("merge.combinedIds", { ids: preview.tax_ids.map((x) => `${x.type} ${x.value}`).join(", ") || "–" })}</p>
                <p className="m-0 mt-1">{t("merge.moves", { name: duplicate ? partyName(duplicate) : "" })}</p>
              </div>
            )}
          </>
        ) : null}
      </div>
      </DialogBody>
    </Dialog>
  );
}
