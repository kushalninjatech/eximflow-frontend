"use client";

// W-02 Record page — reference implementation (dev catalogue). Includes W-04, W-05, W-06, W-07, W-08 and tasks.
import { useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { mockResponse, HOUR, DAY, fromNow } from "@/lib/api/core";
import type { Subject } from "@/lib/api/core/keys";
import { recordAuditMock } from "@/lib/api/audit";
import { useFiles } from "@/lib/api/files";
import { useTasks } from "@/lib/api/tasks";
import { AiMark } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { usePatternsT } from "../i18n";
import { IconHistory, IconEdit } from "@/components/ui/icons";
import { CommentsPanel } from "../panels/comments";
import { FilesPanel } from "../panels/files";
import { HistoryDrawer, HistoryList } from "../panels/history";
import { TasksPanel } from "../panels/tasks";
import { useRecordWrite, type ConflictField } from "../record/conflict";
import { FieldList, InlineField, SectionDrawer } from "../record/fields";
import { RecordPage } from "../record/record-page";
import { Banner } from "../states/states";
import { DateText, MoneyText, NotStated } from "../table/cells";
import { StatusText } from "../table/cells";
import { demoOrders, simulateColleagueEdit, statusLabel, statusTone, useArchiveDemoOrder, useDemoOrder, useRestoreDemoOrder, type DemoOrder } from "./orders";
import { DemoLines } from "./grid-demo";

const INCOTERMS = ["EXW", "FCA", "FOB", "CFR", "CIF", "DAP"].map((v) => ({ value: v, label: v }));

const HAS_NEXT_STEP: Record<DemoOrder["status"], boolean> = { draft: true, confirmed: true, in_production: true, ready: true, shipped: true, invoiced: true, paid: false };

export function RecordDemo() {
  const t = usePatternsT();
  const toast = useToast();
  const params = useSearchParams();
  const id = params.get("id") ?? demoOrders.all()[0]?.id ?? "";
  const role = params.get("role"); // "viewer" shows the read-only / hidden-for-role states
  const viewer = role === "viewer";
  const client = useQueryClient();
  const order = useDemoOrder(id);
  const archive = useArchiveDemoOrder();
  const restore = useRestoreDemoOrder();
  const [history, setHistory] = useState(false);
  const [terms, setTerms] = useState(false);
  const subject: Subject = { type: "sales_order", id };
  const files = useFiles(subject);
  const tasks = useTasks(subject);

  const fields: ConflictField[] = useMemo(
    () => [
      { key: "incoterm", label: "Incoterm" },
      { key: "due", label: "Due" },
      { key: "notes", label: "Notes" },
      { key: "margin_pct", label: "Margin %" },
      { key: "status", label: "Status", format: (v) => statusLabel(String(v)) },
    ],
    [],
  );

  const write = useRecordWrite<DemoOrder>({
    record: order.data,
    noun: t("demo.nounOne"),
    fields,
    authorOf: () => "Arjun Mehta",
    save: async (patch, ifMatch) => {
      const before = demoOrders.get(id);
      const saved = await mockResponse(demoOrders.update(id, patch, ifMatch));
      recordAuditMock(
        subject,
        Object.keys(patch).map((k) => ({ field: k, label: fields.find((f) => f.key === k)?.label ?? k, old: (before as unknown as Record<string, unknown>)[k], new: (patch as Record<string, unknown>)[k] })),
      );
      return saved;
    },
    reload: () => mockResponse(demoOrders.get(id)),
    onSaved: () => client.invalidateQueries({ queryKey: ["patterns-demo"] }),
  });

  const o = order.data;
  const step = o && HAS_NEXT_STEP[o.status] ? t(`demo.steps.${o.status as Exclude<DemoOrder["status"], "paid">}`) : null;

  return (
    <>
      <RecordPage
        screen="W-02"
        noun={t("demo.nounOne")}
        loading={order.isLoading}
        error={order.error}
        onRetry={() => order.refetch()}
        back={{ label: t("demo.title"), href: "/ui/patterns/list" }}
        header={
          o
            ? {
                ref: o.ref,
                title: t("demo.recordTitle", { buyer: o.buyer.name.split(" ")[0] }),
                party: { name: o.buyer.name, country: o.buyer.country, role: t("demo.buyer") },
                status: <StatusText tone={statusTone(o.status)}>{statusLabel(o.status)}</StatusText>,
                facts: [
                  { label: t("demo.value"), value: <MoneyText value={o.value} /> },
                  { label: t("demo.inBase"), value: <MoneyText value={o.value_base} muted /> },
                  { label: t("demo.due"), value: <DateText value={o.due} /> },
                  { label: t("demo.owner"), value: o.owner?.name ?? <NotStated /> },
                  { label: t("demo.incoterm"), value: `${o.incoterm} ${o.pod}` },
                ],
                primary: step ? { label: step, hidden: viewer, onClick: () => toast(t("demo.stepDone", { step })), shortcut: "⌘Enter" } : null,
                secondary: [
                  { label: t("history.title"), icon: <IconHistory size={14} />, onClick: () => setHistory(true) },
                  { label: t("demo.editTerms"), icon: <IconEdit size={14} />, hidden: viewer || !!o.archived_at, onClick: () => setTerms(true) },
                ],
                onDuplicate: viewer ? undefined : () => toast(t("demo.duplicated", { ref: o.ref })),
                more: viewer
                  ? []
                  : [
                      {
                        id: "simulate",
                        label: t("demo.simulateColleague"),
                        onSelect: () => {
                          simulateColleagueEdit(id);
                          toast(t("demo.simulated"), { tone: "info" });
                        },
                      },
                    ],
              }
            : { ref: "", title: "" }
        }
        archive={
          o && !viewer
            ? {
                noun: t("demo.nounOne"),
                reasons: [t("demo.reasonDuplicate"), t("demo.reasonBuyerCancelled"), t("demo.reasonTest")],
                linked: [{ label: o.buyer.name }],
                onConfirm: (reason) => archive.mutateAsync({ id: o.id, ifMatch: o.version, reason }),
                dependentHref: (_d, ref) => `/ui/patterns/list?q=${encodeURIComponent(ref)}`,
              }
            : undefined
        }
        archived={o?.archived_at ? { at: o.archived_at, by: "Priya Kapoor", reason: t("demo.reasonDuplicate"), canRestore: !viewer, onRestore: () => restore.mutateAsync({ id: o.id }) } : null}
        banners={viewer ? <Banner tone="neutral">{t("demo.viewerBanner")}</Banner> : undefined}
        tabs={
          o
            ? [
                {
                  id: "overview",
                  label: t("demo.tabs.overview"),
                  content: (
                    <div className="grid gap-5 2xl:grid-cols-2">
                      <section className="rounded-card border border-hairline bg-panel px-4 py-2 md:px-5">
                        <h2 className="m-0 py-2.5 text-[14px] font-semibold">{t("demo.terms")}</h2>
                        <FieldList>
                          <InlineField label={t("demo.incoterm")} value={o.incoterm} display={o.incoterm} field={{ type: "select", options: INCOTERMS, required: true }} readOnly={viewer || !!o.archived_at} onSave={(v) => write.save({ incoterm: v })} />
                          <InlineField label={t("demo.due")} value={o.due} display={<DateText value={o.due} />} field={{ type: "date", required: true }} readOnly={viewer || !!o.archived_at} onSave={(v) => write.save({ due: v })} />
                          <InlineField label={t("demo.margin")} value={o.margin_pct ?? ""} display={o.margin_pct ? `${o.margin_pct}%` : <NotStated />} field={{ type: "decimal", scale: 1, unit: "%" }} hidden={viewer} onSave={(v) => write.save({ margin_pct: v || null })} />
                          <InlineField label={t("demo.unitCost")} value="" display="" hidden />
                          <InlineField label={t("demo.notes")} value={o.notes ?? ""} display={o.notes ?? <NotStated />} field={{ type: "textarea", maxLength: 500 }} readOnly={viewer || !!o.archived_at} onSave={(v) => write.save({ notes: v || null })} />
                        </FieldList>
                      </section>
                      <section className="rounded-card border border-hairline bg-panel px-4 py-2 md:px-5">
                        <h2 className="m-0 py-2.5 text-[14px] font-semibold">{t("demo.parties")}</h2>
                        <FieldList>
                          <InlineField label={t("demo.buyer")} value={o.buyer.name} display={`${o.buyer.name} · ${o.buyer.country}`} />
                          <InlineField label={t("demo.pod")} value={o.pod} display={<span className="mono">{o.pod}</span>} />
                          <InlineField label={t("demo.owner")} value={o.owner?.name ?? ""} display={o.owner?.name ?? <NotStated />} />
                          <InlineField label={t("demo.created")} value={o.created_at} display={<DateText value={o.created_at} />} />
                        </FieldList>
                      </section>
                    </div>
                  ),
                },
                { id: "lines", label: t("demo.tabs.lines"), count: 4, content: <DemoLines embedded readOnly={viewer || !!o.archived_at} /> },
                { id: "files", label: t("demo.tabs.files"), count: files.items.length || null, content: <FilesPanel subject={subject} readOnly={viewer || !!o.archived_at} /> },
                { id: "tasks", label: t("demo.tabs.tasks"), count: tasks.items.filter((x) => x.status !== "done").length || null, content: <TasksPanel subject={subject} readOnly={viewer} /> },
                { id: "history", label: t("demo.tabs.history"), content: <HistoryList subject={subject} /> },
              ]
            : []
        }
        rail={
          o
            ? {
                deadlines: [
                  { id: "pi", label: t("demo.deadlinePi"), at: fromNow(5 * HOUR) },
                  { id: "lc", label: t("demo.deadlineLc"), at: fromNow(2 * DAY), place: t("demo.deadlineLcPlace") },
                  { id: "cut", label: t("demo.deadlineCutoff"), at: fromNow(9 * DAY), place: "INNSA · IST" },
                ],
                ai: (
                  <ul className="m-0 flex list-none flex-col gap-2.5 p-0 text-[13px]">
                    <li className="flex gap-2">
                      <AiMark size={14} className="mt-0.5" />
                      <span className="flex flex-col gap-0.5">
                        <span className="text-ink-2">{t("demo.aiRead")}</span>
                        <span className="text-[12px] text-ink-4">{t("demo.aiReadMeta")}</span>
                      </span>
                    </li>
                    <li className="flex gap-2">
                      <AiMark size={14} className="mt-0.5" />
                      <span className="flex flex-col gap-0.5">
                        <span className="text-ink-2">{t("demo.aiCheck")}</span>
                        <span className="text-[12px] text-warn-ink">{t("demo.aiCheckMeta")}</span>
                      </span>
                    </li>
                  </ul>
                ),
                related: [
                  { id: "q", ref: "QT-26-0118", label: t("demo.relQuote"), type: "quotation", status: <StatusText tone="ok">{t("demo.accepted")}</StatusText> },
                  { id: "pi", ref: "PI-26-0142", label: t("demo.relPi"), type: "document", status: <StatusText tone="warn">{t("demo.draft")}</StatusText> },
                ],
                comments: <CommentsPanel subject={subject} compact readOnly={viewer} />,
              }
            : undefined
        }
      />
      {o && <HistoryDrawer open={history} onClose={() => setHistory(false)} subject={subject} title={t("demo.historyOf", { ref: o.ref })} />}
      {o && terms && (
        <SectionDrawer
          open
          onClose={() => setTerms(false)}
          title={t("demo.terms")}
          initial={{ incoterm: o.incoterm, due: o.due, margin_pct: o.margin_pct ?? "", notes: o.notes ?? "" }}
          fields={[
            { name: "incoterm", label: t("demo.incoterm"), type: "select", options: INCOTERMS, required: true, help: t("demo.incotermHelp") },
            { name: "due", label: t("demo.due"), type: "date", required: true },
            { name: "margin_pct", label: t("demo.margin"), type: "decimal", scale: 1, unit: "%", max: "95" },
            { name: "notes", label: t("demo.notes"), type: "textarea", span: 2, maxLength: 500 },
          ]}
          onSave={async (v) => {
            const saved = await write.save({ incoterm: String(v.incoterm), due: String(v.due), margin_pct: v.margin_pct ? String(v.margin_pct) : null, notes: v.notes ? String(v.notes) : null });
            if (!saved) throw null;
          }}
        />
      )}
      {write.dialog}
    </>
  );
}
