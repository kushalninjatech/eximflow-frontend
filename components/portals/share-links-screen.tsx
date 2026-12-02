"use client";

// SHP-21 Share links: every link the workspace has given out, and the create dialog. Shipments open it by URL
// (`/share-links?new=1&shipment_id=…&shipment_ref=…`), so no module imports another's components.
import { useMemo } from "react";
import { DataTable, ListPage, StatusText, useListState, type FilterField, type QuickFilter, type TableColumn } from "@/components/patterns";
import { RefChip, useToast } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { useErrorText } from "@/lib/i18n/errors";
import { usePermission } from "@/lib/permissions";
import { formatDate, formatRelative } from "@/lib/format";
import { useRevokeShareLink, useShareLinks, type ShareLink } from "@/lib/api/share-links";
import { linkStatus, linkTone } from "@/lib/api/share-links/logic";
import { useSetUrlParams } from "@/components/risk/kit";
import { useSearchParams } from "next/navigation";
import { ShareLinkDialog } from "./share-link-dialog";

export function ShareLinksScreen() {
  const t = useT("portals");
  const toast = useToast();
  const errorText = useErrorText();
  const params = useSearchParams();
  const setParams = useSetUrlParams();
  const canWrite = usePermission("trade:write");
  const creating = params.get("new") === "1";
  const shipmentId = params.get("shipment_id");
  const shipmentRef = params.get("shipment_ref");
  const fixed = useMemo(() => (shipmentId ? { id: shipmentId, ref: shipmentRef ?? shipmentId } : null), [shipmentId, shipmentRef]);
  const fields = useMemo<FilterField<ShareLink>[]>(
    () => [
      { id: "status", label: t("share.col.status"), type: "enum", options: (["active", "expired", "revoked"] as const).map((s) => ({ value: s, label: t(`share.status.${s}`) })), value: (r) => linkStatus(r) },
      { id: "subject", label: t("share.col.what"), type: "enum", options: (["shipment", "document_set"] as const).map((s) => ({ value: s, label: t(`share.subject.${s}`) })), value: (r) => r.subject_type },
      { id: "shipment", label: t("share.fields.shipment"), type: "text", value: (r) => r.shipment_ref },
      { id: "expires_at", label: t("share.col.expires"), type: "date", value: (r) => r.expires_at },
    ],
    [t],
  );
  const quick = useMemo<QuickFilter[]>(() => (["active", "expired", "revoked"] as const).map((s) => ({ id: s, label: t(`share.status.${s}`), clauses: [{ field: "status", op: "in", values: [s] }] })), [t]);
  const list = useListState<ShareLink>({ page: "share-links", fields, quickFilters: quick, defaults: { sort: [{ id: "created_at", desc: true }] }, sortToQuery: () => ({}) });
  const links = useShareLinks({});
  const revoke = useRevokeShareLink();
  const rows = useMemo(() => list.apply(links.items, { search: (r) => `${r.recipient_name} ${r.recipient_email ?? ""} ${r.shipment_ref}` }), [list, links.items]);

  const columns = useMemo<TableColumn<ShareLink>[]>(
    () => [
      { id: "recipient", header: t("share.fields.recipient"), minWidth: 220, value: (r) => r.recipient_name, cell: (r) => <span className="flex min-w-0 flex-col leading-tight"><span className="truncate font-medium text-ink">{r.recipient_name}</span>{r.recipient_email && <span className="truncate text-[12px] text-ink-4">{r.recipient_email}</span>}<span className="mono text-[12px] text-ink-3 md:hidden">{r.shipment_ref}</span></span>, card: "title", hideable: false },
      { id: "shipment", header: t("share.fields.shipment"), width: 150, value: (r) => r.shipment_ref, cell: (r) => <RefChip value={r.shipment_ref} href={`/shipments/${r.shipment_ref}`} size="sm" />, card: "hidden" },
      { id: "what", header: t("share.col.what"), width: 170, value: (r) => r.subject_type, cell: (r) => <span className="text-ink-2">{r.subject_type === "document_set" ? t("share.docCount", { count: r.document_ids.length }) : t("share.subject.shipment")}{r.show_commercial ? ` · ${t("share.withValues")}` : ""}</span>, card: "meta" },
      { id: "created_at", header: t("share.col.created"), kind: "date", width: 170, value: (r) => r.created_at, cell: (r) => <span className="text-ink-3">{r.created_by_name} · {formatRelative(r.created_at)}</span>, card: "hidden" },
      { id: "expires_at", header: t("share.col.expires"), kind: "date", width: 116, value: (r) => r.expires_at, cell: (r) => <span className="tabular text-ink-3" title={formatDate(r.expires_at, { day: "numeric", month: "short", year: "numeric" })}>{linkStatus(r) === "active" ? formatRelative(r.expires_at) : formatDate(r.expires_at)}</span>, card: "meta" },
      { id: "views", header: t("share.col.views"), width: 136, value: (r) => r.view_count, cell: (r) => <span className="text-ink-3">{t("share.views", { count: r.view_count })}</span>, card: "hidden" },
      { id: "status", header: t("share.col.status"), kind: "status", width: 132, value: (r) => linkStatus(r), cell: (r) => <StatusText tone={linkTone(linkStatus(r))}>{t(`share.status.${linkStatus(r)}`)}</StatusText>, card: "badge" },
    ],
    [t],
  );

  return (
    <>
      <ListPage
        list={list}
        screen="SHP-21"
        title={t("share.listTitle")}
        meta={t("share.listSubtitle")}
        noun={t("share.noun")}
        count={rows.length}
        archivable={false}
        savedViews={false}
        primaryAction={canWrite ? { label: t("share.new"), onClick: () => setParams({ new: "1" }), shortcut: "N" } : null}
        loading={links.query.isLoading}
        error={links.query.error}
        onRetry={() => links.query.refetch()}
        isEmpty={rows.length === 0}
        empty={{ title: t("share.emptyTitle"), body: t("share.empty") }}
      >
        <DataTable
          label={t("share.listTitle")}
          list={list}
          rows={rows}
          columns={columns}
          getRowId={(r) => r.id}
          sorting="client"
          selectable={false}
          fill={false}
          persistKey="share-links"
          onRowOpen={(r) => setParams({ new: "1", shipment_id: r.shipment_id, shipment_ref: r.shipment_ref })}
          rowActions={(r) =>
            linkStatus(r) === "active" && canWrite
              ? [
                  { id: "new", label: t("share.newForShipment", { ref: r.shipment_ref }), onSelect: () => setParams({ new: "1", shipment_id: r.shipment_id, shipment_ref: r.shipment_ref }) },
                  { id: "revoke", label: t("share.actions.revoke"), tone: "danger", onSelect: () => revoke.mutate(r.id, { onSuccess: () => toast(t("share.revoked", { name: r.recipient_name })), onError: (e) => toast(errorText(e), { tone: "block" }) }) },
                ]
              : [{ id: "new", label: t("share.newForShipment", { ref: r.shipment_ref }), onSelect: () => setParams({ new: "1", shipment_id: r.shipment_id, shipment_ref: r.shipment_ref }) }]
          }
        />
      </ListPage>
      <ShareLinkDialog open={creating} onClose={() => setParams({ new: null, shipment_id: null, shipment_ref: null })} shipment={fixed} />
    </>
  );
}
