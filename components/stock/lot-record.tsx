"use client";

// STK-02 Lot record (opens STK-03, QC-01; links QC-02)
import Link from "next/link";
import { useState } from "react";
import { DateText, FilesPanel, HistoryList, RecordPage, StatusText } from "@/components/patterns";
import { Button, ButtonLink, ConfirmDialog, RefChip, Select, useToast, unitLabel } from "@/components/ui";
import { useBreadcrumb } from "@/components/shell/shell-context";
import { useT } from "@/lib/i18n";
import { coaRows, expiryState, qcChangeIssue, type QcStatus } from "@/lib/api/stock";
import { useDeallocateLot, useInspections, useLot, useUpdateLot } from "@/lib/api/stock/hooks";
import { useProductSpecs } from "@/lib/api/products/hooks";
import { subjectHref } from "@/components/shell/subject-links";
import { Section, useApiErrorText, useIssueText, useLooseT, usePermSet, useToday } from "@/components/products/shared";
import { ExpiryText, QcPill, Qty, qtyText } from "./common";
import { AllocateDialog } from "./allocate-dialog";
import { InspectionDialog } from "./inspection-dialog";

export function LotScreen({ id }: { id: string }) {
  const t = useT("purchasing");
  const lt = useLooseT("purchasing");
  const issueText = useIssueText("purchasing");
  const errorText = useApiErrorText("purchasing");
  const toast = useToast();
  const today = useToday();
  const { perms } = usePermSet();
  const lot = useLot(id);
  const l = lot.data;
  const inspections = useInspections(id);
  const specs = useProductSpecs(l?.product_id ?? null);
  const update = useUpdateLot(id);
  const dealloc = useDeallocateLot(id);
  const [dialog, setDialog] = useState<null | "allocate" | "inspect" | { qc: QcStatus } | { release: string }>(null);
  useBreadcrumb(l ? `${l.lot_no} · ${l.sku}` : null);

  if (!l) return <RecordPage screen="STK-02" noun={t("lot.noun")} loading={lot.isLoading} error={lot.error} onRetry={() => void lot.refetch()} back={{ label: t("stock.title"), href: "/stock?by=lot" }} header={{ ref: "", title: "" }} tabs={[]} />;

  const canWrite = perms.has("trade:write");
  const coa = coaRows(specs.data ?? [], l.results);
  const exp = expiryState(l.expiry_date, today);

  return (
    <>
      <RecordPage
        screen="STK-02"
        noun={t("lot.noun")}
        back={{ label: t("stock.title"), href: "/stock?by=lot" }}
        header={{
          ref: l.lot_no,
          title: l.product_name,
          status: (
            <span className="inline-flex flex-wrap items-center gap-2">
              <QcPill status={l.qc_status} />
              <Link href={`/products/${l.product_id}`} className="mono text-[12.5px] text-action hover:underline max-md:inline-flex max-md:min-h-11 max-md:items-center">
                {l.sku}
              </Link>
              {l.batch_no && <span className="text-[12.5px] text-ink-4">{t("lot.batch", { batch: l.batch_no })}</span>}
            </span>
          ),
          facts: [
            { label: t("stock.onHand"), value: <Qty value={l.quantity_on_hand} unit={l.unit} strong /> },
            { label: t("stock.reserved"), value: <Qty value={l.quantity_reserved} unit={l.unit} /> },
            { label: t("stock.free"), value: <Qty value={l.quantity_free} unit={l.unit} strong /> },
            { label: t("stock.warehouse"), value: l.warehouse_name },
            { label: t("stock.expiry"), value: <ExpiryText date={l.expiry_date} today={today} /> },
          ],
          primary: canWrite ? (l.qc_status === "passed" && exp !== "expired" ? { label: t("stock.allocate"), onClick: () => setDialog("allocate") } : { label: t("lot.recordInspection"), onClick: () => setDialog("inspect") }) : null,
          secondary: [
            { label: t("lot.recordInspection"), onClick: () => setDialog("inspect"), hidden: !canWrite || l.qc_status !== "passed" },
            { label: t("lot.coa"), href: `/stock/lots/${id}/coa` },
          ],
        }}
        banners={exp === "expired" ? <p className="m-0 rounded-control border border-block-line bg-block-tint px-3 py-2 text-[13px] text-block-ink">{t("lot.expiredBanner")}</p> : undefined}
        tabs={[
          {
            id: "movements",
            label: t("lot.movements"),
            count: l.movements.length,
            content: (
              <Section title={t("lot.movements")}>
                {l.movements.length === 0 ? (
                  <p className="m-0 px-4 py-5 text-[13px] text-ink-4 md:px-5">{t("lot.noMovements")}</p>
                ) : (
                  <ol className="m-0 list-none divide-y divide-line-soft p-0">
                    {[...l.movements]
                      .sort((a, b) => b.at.localeCompare(a.at))
                      .map((m) => (
                        <li key={m.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5 md:grid-cols-[160px_minmax(0,1fr)_140px] md:px-5">
                          <span className="text-[12.5px] text-ink-4 max-md:hidden">
                            <DateText value={m.at} />
                          </span>
                          <span className="flex min-w-0 flex-col">
                            <span className="text-[13.5px] text-ink">{lt(`movement.${m.kind}`)}</span>
                            <span className="truncate text-[12px] text-ink-4">{[m.ref, m.note].filter(Boolean).join(" · ")}</span>
                          </span>
                          <span className={`mono tabular text-end text-[13.5px] ${m.quantity.startsWith("-") ? "text-block-ink" : m.kind === "qc" ? "text-ink-4" : "text-ok-ink"}`}>
                            {m.kind === "qc" ? "—" : `${m.quantity.startsWith("-") ? "−" : "+"}${qtyText(m.quantity.replace("-", ""))} ${unitLabel(l.unit)}`}
                          </span>
                        </li>
                      ))}
                  </ol>
                )}
              </Section>
            ),
          },
          {
            id: "allocations",
            label: t("lot.allocations"),
            count: l.allocations.length || null,
            content: (
              <Section
                title={t("lot.allocations")}
                actions={
                  canWrite && l.qc_status === "passed" && exp !== "expired" ? (
                    <Button size="sm" variant="secondary" onClick={() => setDialog("allocate")}>
                      {t("stock.allocate")}
                    </Button>
                  ) : undefined
                }
              >
                {l.allocations.length === 0 ? (
                  <p className="m-0 px-4 py-5 text-[13px] text-ink-4 md:px-5">{t("lot.noAllocations")}</p>
                ) : (
                  <ul className="m-0 list-none divide-y divide-line-soft p-0">
                    {l.allocations.map((a) => (
                      <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5">
                        <span className="flex items-center gap-2">
                          <RefChip value={a.subject_ref} href={subjectHref(a.subject_type, a.subject_id) ?? undefined} size="sm" />
                          <span className="text-[12.5px] text-ink-4">{lt(`lot.subject.${a.subject_type}`)}</span>
                        </span>
                        <span className="flex items-center gap-3">
                          <Qty value={a.quantity} unit={a.unit} strong />
                          <span className="text-[12px] text-ink-4">
                            <DateText value={a.created_at} mode="relative" />
                          </span>
                          {canWrite && (
                            <Button size="sm" variant="ghost" onClick={() => setDialog({ release: a.id })}>
                              {t("lot.release")}
                            </Button>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            ),
          },
          {
            id: "qc",
            label: t("lot.qcTab"),
            count: inspections.data?.length || null,
            content: (
              <div className="flex flex-col gap-5">
                <Section
                  title={t("lot.qcStatus")}
                  description={t("lot.qcHint")}
                  actions={
                    canWrite ? (
                      <Button size="sm" variant="secondary" onClick={() => setDialog("inspect")}>
                        {t("lot.recordInspection")}
                      </Button>
                    ) : undefined
                  }
                >
                  <div className="flex flex-wrap items-end gap-3 px-4 py-4 md:px-5">
                    <QcPill status={l.qc_status} />
                    {canWrite && (
                      <Select
                        label={t("lot.changeQc")}
                        size="sm"
                        value={l.qc_status}
                        onChange={(v) => v !== l.qc_status && setDialog({ qc: v as QcStatus })}
                        options={(["pending", "passed", "on_hold", "failed"] as const).map((q) => ({ value: q, label: lt(`qc.${q}`) }))}
                        className="w-[200px]"
                      />
                    )}
                  </div>
                </Section>
                <Section title={t("lot.inspections")}>
                  {(inspections.data ?? []).length === 0 ? (
                    <p className="m-0 px-4 py-5 text-[13px] text-ink-4 md:px-5">{t("lot.noInspections")}</p>
                  ) : (
                    <ul className="m-0 list-none divide-y divide-line-soft p-0">
                      {(inspections.data ?? []).map((i) => (
                        <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5">
                          <span className="flex flex-col">
                            <span className="flex items-center gap-2">
                              <span className="mono text-[13px] text-ink">{i.ref}</span>
                              <StatusText tone={i.result === "passed" ? "ok" : i.result === "failed" ? "block" : "warn"}>{lt(`inspection.${i.result}`)}</StatusText>
                            </span>
                            <span className="text-[12.5px] text-ink-4">
                              {i.agency} · <DateText value={i.inspected_on} /> · {i.lot_nos.join(", ")}
                            </span>
                          </span>
                          {i.notes && <span className="max-w-md text-[12.5px] text-ink-3">{i.notes}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </Section>
              </div>
            ),
          },
          {
            id: "coa",
            label: t("lot.coa"),
            content: (
              <Section
                title={t("lot.coa")}
                description={coa.rows.length ? lt(`coa.verdict${coa.verdict === "pass" ? "Pass" : coa.verdict === "fail" ? "Fail" : "Incomplete"}`) : t("lot.noSpecs")}
                actions={
                  <ButtonLink href={`/stock/lots/${id}/coa`} size="sm" variant="secondary">
                    {t("lot.openCoa")}
                  </ButtonLink>
                }
              >
                {coa.rows.length > 0 && (
                  <ul className="m-0 list-none divide-y divide-line-soft p-0">
                    {coa.rows.map((r) => (
                      <li key={r.spec_id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 md:px-5">
                        <span className="text-[13.5px] text-ink">{r.parameter}</span>
                        <span className="flex items-center gap-3">
                          <span className="mono tabular text-[13px] text-ink-2">{r.result ?? "—"}</span>
                          <StatusText tone={r.verdict === "pass" ? "ok" : r.verdict === "fail" ? "block" : r.verdict === "check" ? "info" : "warn"}>{lt(`coa.${r.verdict}`)}</StatusText>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            ),
          },
          { id: "files", label: t("lot.files"), content: <FilesPanel subject={{ type: "product", id: l.product_id }} readOnly={!canWrite} /> },
          { id: "history", label: t("tabs.history"), content: <HistoryList subject={{ type: "product", id: l.product_id }} /> },
        ]}
        rail={{
          related: [
            ...(l.goods_receipt_ref ? [{ id: "grn", ref: l.goods_receipt_ref, label: l.supplier_name ?? t("lot.receipt"), type: "goods_receipt", href: "/purchasing/receipts" }] : []),
            { id: "product", ref: l.sku, label: l.product_name, type: "product", href: `/products/${l.product_id}` },
          ],
        }}
      />
      {dialog === "allocate" && <AllocateDialog lotId={id} productId={l.product_id} onClose={() => setDialog(null)} />}
      {dialog === "inspect" && <InspectionDialog lotIds={[id]} onClose={() => setDialog(null)} />}
      {dialog && typeof dialog === "object" && "qc" in dialog && (
        <ConfirmDialog
          open
          onClose={() => setDialog(null)}
          title={t("lot.qcConfirmTitle", { lot: l.lot_no, status: lt(`qc.${dialog.qc}`) })}
          confirmLabel={t("lot.qcConfirm")}
          tone={dialog.qc === "failed" ? "danger" : "default"}
          busy={update.isPending}
          onConfirm={async () => {
            const issue = qcChangeIssue(l, dialog.qc);
            if (issue) {
              toast(issueText(issue), { tone: "block" });
              return;
            }
            try {
              await update.mutateAsync({ body: { qc_status: dialog.qc }, version: l.version });
              toast(t("lot.qcChanged", { status: lt(`qc.${dialog.qc}`) }), { tone: "ok" });
              setDialog(null);
            } catch (err) {
              toast(errorText(err), { tone: "block" });
            }
          }}
        >
          <p className="m-0 text-[13.5px] text-ink-2">{qcChangeIssue(l, dialog.qc) ? issueText(qcChangeIssue(l, dialog.qc)!) : t("lot.qcBody")}</p>
        </ConfirmDialog>
      )}
      {dialog && typeof dialog === "object" && "release" in dialog && (
        <ConfirmDialog
          open
          onClose={() => setDialog(null)}
          title={t("lot.releaseTitle")}
          confirmLabel={t("lot.release")}
          busy={dealloc.isPending}
          onConfirm={async () => {
            try {
              await dealloc.mutateAsync({ allocationId: dialog.release });
              toast(t("lot.released"), { tone: "ok" });
              setDialog(null);
            } catch (err) {
              toast(errorText(err), { tone: "block" });
            }
          }}
        >
          <p className="m-0 text-[13.5px] text-ink-2">{t("lot.releaseBody")}</p>
        </ConfirmDialog>
      )}
    </>
  );
}
