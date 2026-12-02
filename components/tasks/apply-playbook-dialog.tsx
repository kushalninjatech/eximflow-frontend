// TSK-04 Apply playbook (dialog): pick a playbook, preview the tasks it creates on a shipment, create them.
// Opens from a shipment by URL: /tasks?apply=playbook&shipment=<id> (or from Settings › Playbooks).
"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";
import { getLocaleContext } from "@/lib/locale-context";
import { usePermission } from "@/lib/permissions";
import { useErrorText } from "@/lib/i18n/errors";
import { Banner, Button, Combobox, Dialog, useToast } from "@/components/ui";
import { IconAlert, IconClock } from "@/components/ui/icons";
import { planPlaybook, sortSteps } from "@/lib/api/operations";
import { personName, useApplyPlaybook, usePlaybooks, useShipmentPlan, useWorkspacePeople } from "@/lib/api/operations/hooks";
import { useLinkTargets } from "@/lib/api/inbox/hooks";

export function ApplyPlaybookDialog({ shipmentId: initialShipment, playbookId: initialPlaybook, onClose }: { shipmentId?: string | null; playbookId?: string | null; onClose: () => void }) {
  const t = useT("tasks");
  const toast = useToast();
  const errorText = useErrorText();
  const canWrite = usePermission("trade:write");
  const people = useWorkspacePeople();
  const playbooks = usePlaybooks(false);
  const [shipmentId, setShipmentId] = useState(initialShipment ?? "");
  const [q, setQ] = useState("");
  const targets = useLinkTargets(q, !initialShipment);
  const [playbookId, setPlaybookId] = useState(initialPlaybook ?? "");
  const plan = useShipmentPlan(shipmentId || null);
  const apply = useApplyPlaybook();
  const tz = (getLocaleContext().workspaceTimeZone ?? getLocaleContext().timeZone);

  const pb = playbooks.data?.items.find((p) => p.id === playbookId) ?? null;
  const preview = useMemo(() => (pb && plan.data ? planPlaybook(sortSteps(pb.steps), plan.data.dates, { timeZone: tz, ownerId: plan.data.owner_user_id }) : []), [pb, plan.data, tz]);
  const dated = preview.filter((p) => p.due_at);
  const waiting = preview.filter((p) => !p.due_at);

  const submit = () =>
    apply.mutate(
      { shipmentId, playbookId },
      {
        onSuccess: (r) => {
          const later = r.skipped.filter((s) => s.reason === "anchor_unknown").length;
          const already = r.skipped.filter((s) => s.reason === "already_applied").length;
          toast(t("apply.done", { count: r.created.length }), {
            tone: "ok",
            description: [later ? t("apply.waitingNote", { count: later }) : null, already ? t("apply.alreadyNote", { count: already }) : null].filter(Boolean).join(" · ") || undefined,
          });
          onClose();
        },
        onError: (e) => toast(errorText(e), { tone: "block" }),
      },
    );

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={t("apply.title")}
      description={plan.data ? t("apply.descriptionFor", { ref: plan.data.ref }) : t("apply.description")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("create.cancel")}
          </Button>
          <Button variant="primary" onClick={submit} loading={apply.isPending} disabled={!canWrite || !pb || !plan.data || dated.length === 0}>
            {t("apply.submit", { count: dated.length })}
          </Button>
        </>
      }
    >
      <div data-screen="TSK-04" className="flex flex-col gap-4 px-5 py-4">
        {!canWrite && <Banner tone="warn">{t("apply.readOnly")}</Banner>}
        <div className="flex flex-col gap-3">
          {!initialShipment && (
            <Combobox
              label={t("apply.shipment")}
              value={shipmentId}
              onChange={(v) => setShipmentId(v)}
              onQueryChange={setQ}
              serverFiltered
              options={(targets.data ?? []).filter((x) => x.kind === "shipment").map((x) => ({ value: x.id, label: x.label, description: x.line }))}
              placeholder={t("apply.shipmentPlaceholder")}
            />
          )}
          <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
            <legend className="mb-1.5 p-0 text-[13px] font-medium text-ink">{t("apply.playbook")}</legend>
            {playbooks.isLoading ? (
              <div className="grid gap-2 sm:grid-cols-2" aria-hidden="true">
                {[0, 1].map((i) => (
                  <span key={i} className="skeleton h-[68px] w-full rounded-card" />
                ))}
              </div>
            ) : (
              <div role="radiogroup" aria-label={t("apply.playbook")} className="grid gap-2 sm:grid-cols-2">
                {(playbooks.data?.items ?? []).map((p) => {
                  const on = p.id === playbookId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setPlaybookId(p.id)}
                      className={cn(
                        "press flex min-h-[68px] min-w-0 flex-col items-start gap-1 rounded-card border px-3.5 py-2.5 text-start transition-[border-color,box-shadow,background-color]",
                        on ? "border-action bg-action-tint/40 shadow-[0_0_0_1px_var(--color-action)]" : "border-line bg-panel hover:border-ink-6 hover:bg-subtle",
                      )}
                    >
                      <span className="flex w-full items-center gap-2">
                        <span className={cn("flex size-3.5 shrink-0 items-center justify-center rounded-full border-[1.5px]", on ? "border-action" : "border-ink-5")} aria-hidden="true">
                          {on && <span className="size-1.5 rounded-full bg-action" />}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-ink">{p.name}</span>
                        <span className="tabular shrink-0 text-[11.5px] text-ink-4">{t("playbooks.steps", { count: p.steps.length })}</span>
                      </span>
                      {(p.applies_to || p.description) && <span className="line-clamp-1 ps-[22px] text-[12px] text-ink-4">{p.applies_to ?? p.description}</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </fieldset>
        </div>
        {plan.isError && <Banner tone="block">{errorText(plan.error)}</Banner>}
        {pb && plan.data && (
          <div className="overflow-hidden rounded-card border border-hairline">
            <table className="w-full border-collapse text-[13px]">
              <caption className="sr-only">{t("apply.previewCaption")}</caption>
              <thead className="bg-subtle text-[12px] text-ink-4">
                <tr>
                  <th scope="col" className="px-3 py-2 text-start font-medium">{t("apply.colTask")}</th>
                  <th scope="col" className="px-3 py-2 text-start font-medium">{t("apply.colDue")}</th>
                  <th scope="col" className="px-3 py-2 text-start font-medium max-md:hidden">{t("apply.colOwner")}</th>
                </tr>
              </thead>
              <tbody>
                {preview.map((p) => (
                  <tr key={p.step_id} className={cn("border-t border-line-soft", !p.due_at && "text-ink-4")}>
                    <td className="px-3 py-2.5">
                      <span className="block">{p.title}</span>
                      {p.checklist.length > 0 && <span className="text-[11.5px] text-ink-4">{t("apply.checklist", { count: p.checklist.length })}</span>}
                    </td>
                    <td className="px-3 py-2.5 tabular">
                      {p.due_at ? (
                        <span className={cn("inline-flex items-center gap-1", p.in_past && "text-warn-ink")}>
                          {p.in_past && <IconAlert size={12} />}
                          {formatDateTime(p.due_at)}
                          {p.in_past && <span className="sr-only">{t("apply.inPast")}</span>}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <IconClock size={12} />
                          {t("apply.whenKnown", { anchor: t(`anchors.${p.unresolved_anchor ?? "etd"}`) })}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 max-md:hidden">{personName(people.data, p.assignee_user_id) ?? t("row.unassigned")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pb && plan.data && (
          <p className="m-0 text-[12.5px] text-ink-3">
            {t("apply.summary", { count: dated.length })}
            {waiting.length > 0 && ` ${t("apply.waitingNote", { count: waiting.length })}`}
            {preview.some((p) => p.in_past) && ` ${t("apply.pastNote")}`}
          </p>
        )}
      </div>
    </Dialog>
  );
}
