"use client";

// TLY-01 Tally: bridge status, voucher and ledger mapping, sync log with retries, bridge pairing.
import { useMemo, useState } from "react";
import { bridgeState, bridgeTone, canRetry, failureGroups, mappingBody, mappingErrors, sortLog, type SyncLogEntry, type SyncStatus, type TallyMappings, type VoucherKind } from "@/lib/api/tally";
import { useCreateBridgeKey, useRetryTallyEntry, useSaveTallyMappings, useTallyMappings, useTallyStatus, useTallySyncLog, useTallySyncNow } from "@/lib/api/tally/hooks";
import { isApiError, isConflictError } from "@/lib/api/core/errors";
import { useErrorText } from "@/lib/i18n/errors";
import { subjectHref } from "@/components/shell/subject-links";
import { useBreadcrumb } from "@/components/shell/shell-context";
import { ErrorPanel } from "@/components/patterns";
import { Button, Callout, RadioGroup, RefChip, Segmented, Switch, TextInput } from "@/components/ui";
import { IconRefresh, IconDownload, IconCopy } from "@/components/ui/icons";
import { formatRelative } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { Panel, PanelHead, QueryGate, ReadOnlyNote, SettingsPage, useHas, useRun, type Tx, StatusLabel } from "@/components/settings/kit";
import Link from "next/link";

const VOUCHERS: VoucherKind[] = ["sales_invoice", "credit_note", "debit_note", "receipt", "bank_charges", "forex_gain_loss"];
const LEDGERS = ["sales_export", "sales_domestic", "freight", "insurance", "bank_charges", "forex_gain_loss", "round_off"] as const;

function useDataT() {
  const t = useT("data");
  return { t, tx: t as unknown as Tx };
}

export function TallyScreen() {
  const { t, tx } = useDataT();
  const has = useHas();
  const canManage = has("integrations:manage");
  const status = useTallyStatus();
  const sync = useTallySyncNow();
  const run = useRun();
  useBreadcrumb("Tally");
  const s = status.data;
  const state = s ? bridgeState(s) : "never_connected";
  return (
    <SettingsPage
      screen="TLY-01"
      title={t("tally.title")}
      description={t("tally.intro")}
      actions={
        canManage && s ? (
          <Button
            variant="primary"
            size="sm"
            icon={<IconRefresh size={13} />}
            loading={sync.isPending}
            onClick={() =>
              run(
                () =>
                  sync.mutateAsync().catch((err: unknown) => {
                    throw isApiError(err) && err.code === "bridge_offline" ? new Error(t("tally.bridgeOffline")) : err;
                  }),
                { success: t("tally.syncQueued") },
              )
            }
          >
            {t("tally.syncNow")}
          </Button>
        ) : null
      }
    >
      {!canManage && <ReadOnlyNote>{t("tally.readOnly")}</ReadOnlyNote>}
      <QueryGate query={status} skeleton={<div className="skeleton h-[120px] rounded-card" />}>
        {() => (
          <>
            {state === "offline" && <Callout tone="block" title={t("tally.offlineTitle")}>{t("tally.offlineBody", { machine: s!.bridge.machine_name ?? "" })}</Callout>}
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              <Fact label={t("tally.facts.bridge")} value={<StatusLabel tone={bridgeTone(state, s!.failed)}>{tx(`tally.bridge.${state}`)}</StatusLabel>} detail={s!.bridge.machine_name ? `${s!.bridge.machine_name}${s!.bridge.version ? ` · v${s!.bridge.version}` : ""}` : t("tally.notInstalled")} />
              <Fact label={t("tally.facts.company")} value={s!.bridge.tally_company ?? t("tally.none")} detail={s!.bridge.last_seen_at ? t("tally.seen", { when: formatRelative(s!.bridge.last_seen_at) }) : undefined} />
              <Fact label={t("tally.facts.lastSync")} value={s!.last_sync_at ? formatRelative(s!.last_sync_at) : t("tally.never")} detail={s!.next_sync_at ? t("tally.next", { when: formatRelative(s!.next_sync_at) }) : undefined} />
              <Fact label={t("tally.facts.today")} value={t("tally.synced", { count: s!.synced_today })} detail={t("tally.pendingFailed", { pending: s!.pending, failed: s!.failed })} tone={s!.failed ? "block" : undefined} />
            </div>
          </>
        )}
      </QueryGate>
      <SyncLog canManage={canManage} />
      <Mappings canManage={canManage} />
      <Bridge canManage={canManage} />
    </SettingsPage>
  );
}

function Fact({ label, value, detail, tone }: { label: string; value: React.ReactNode; detail?: string; tone?: "block" }) {
  return (
    <Panel className="flex min-w-0 flex-col gap-1 p-3.5 [overflow-wrap:anywhere]">
      <span className="text-[12px] text-ink-4">{label}</span>
      <span className="text-[15px] font-semibold text-ink">{value}</span>
      {detail && <span className={tone === "block" ? "text-[12px] text-block-ink" : "text-[12px] text-ink-4"}>{detail}</span>}
    </Panel>
  );
}

function SyncLog({ canManage }: { canManage: boolean }) {
  const { t, tx } = useDataT();
  const [filter, setFilter] = useState<"all" | SyncStatus>("all");
  const q = useTallySyncLog(filter === "all" ? undefined : filter);
  const retry = useRetryTallyEntry();
  const run = useRun();
  const rows = useMemo(() => sortLog(q.items ?? []), [q.items]);
  const groups = failureGroups(rows);
  return (
    <Panel as="section" aria-labelledby="log-h" className="overflow-hidden">
      <PanelHead
        title={<span id="log-h">{t("tally.log.title")}</span>}
        meta={t("tally.log.meta")}
        actions={<Segmented size="sm" label={t("tally.log.filter")} value={filter} onChange={setFilter} items={(["all", "failed", "pending", "synced"] as const).map((k) => ({ key: k, label: tx(`tally.log.filters.${k}`) }))} />}
      />
      {groups.length > 0 && (
        <div className="flex flex-col gap-1.5 border-b border-line-soft bg-block-tint/40 px-4 py-3">
          {groups.map((g) => (
            <p key={g.message} className="m-0 text-[12.5px] text-block-ink">
              {t("tally.log.group", { message: g.message, count: g.count })}
            </p>
          ))}
        </div>
      )}
      {q.query.error ? (
        <ErrorPanel error={q.query.error} onRetry={() => q.query.refetch()} compact />
      ) : q.query.isPending ? (
        <div className="skeleton m-4 h-32 rounded-control" />
      ) : rows.length === 0 ? (
        <p className="m-0 px-4 py-8 text-center text-[13px] text-ink-4">{t("tally.log.empty")}</p>
      ) : (
        <ul className="m-0 list-none divide-y divide-hairline p-0">
          {rows.map((e) => (
            <LogRow key={e.id} e={e} canManage={canManage} retrying={retry.isPending && retry.variables?.id === e.id} onRetry={() => run(() => retry.mutateAsync(e), { success: t("tally.log.retrying", { ref: e.subject_ref ?? "" }) })} />
          ))}
        </ul>
      )}
      {q.hasMore && (
        <div className="border-t border-line-soft p-3 text-center">
          <Button size="sm" variant="ghost" loading={q.isLoadingMore} onClick={() => q.loadMore()}>
            {t("tally.log.more")}
          </Button>
        </div>
      )}
    </Panel>
  );
}

function LogRow({ e, canManage, retrying, onRetry }: { e: SyncLogEntry; canManage: boolean; retrying: boolean; onRetry: () => void }) {
  const { t, tx } = useDataT();
  const href = subjectHref(e.subject_type, e.subject_id);
  const tone = e.status === "synced" ? "ok" : e.status === "failed" ? "block" : "warn";
  return (
    <li className="grid items-center gap-x-4 gap-y-1 px-4 py-3 md:grid-cols-[minmax(0,1fr)_150px_auto]">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <span className="font-medium text-ink">{tx(`tally.kinds.${e.kind}`)}</span>
          {e.subject_ref && (href ? <Link href={href} className="hit-y mono text-action hover:underline">{e.subject_ref}</Link> : <span className="mono text-ink-3">{e.subject_ref}</span>)}
          {e.tally_voucher_number && <RefChip value={e.tally_voucher_number} size="sm" />}
        </div>
        <div className="text-[12px] text-ink-4">
          {formatRelative(e.at)}
          {e.attempts > 1 ? ` · ${t("tally.log.attempts", { count: e.attempts })}` : ""}
          {e.message ? <span className={e.status === "failed" ? "text-block-ink" : undefined}> · {e.message}</span> : null}
        </div>
      </div>
      <StatusLabel tone={tone}>{tx(`tally.log.status.${e.status}`)}</StatusLabel>
      <div className="justify-self-end">
        {canManage && canRetry(e) && (
          <Button size="sm" variant="secondary" loading={retrying} onClick={onRetry}>
            {t("tally.log.retry")}
          </Button>
        )}
      </div>
    </li>
  );
}

function Mappings({ canManage }: { canManage: boolean }) {
  const { t } = useDataT();
  const q = useTallyMappings();
  return (
    <Panel as="section" aria-labelledby="map-h">
      <PanelHead title={<span id="map-h">{t("tally.map.title")}</span>} meta={t("tally.map.meta")} />
      <div className="p-4">
        <QueryGate query={q} fields={6}>
          {() => <MappingForm key={q.data!.version} m={q.data!} canManage={canManage} />}
        </QueryGate>
      </div>
    </Panel>
  );
}

function MappingForm({ m, canManage }: { m: TallyMappings; canManage: boolean }) {
  const { t, tx } = useDataT();
  const save = useSaveTallyMappings();
  const run = useRun();
  const errorText = useErrorText();
  const [v, setV] = useState(() => mappingBody(m));
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errors = tried ? mappingErrors(v) : {};
  const dirty = JSON.stringify(v) !== JSON.stringify(mappingBody(m));
  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setTried(true);
        if (Object.keys(mappingErrors(v)).length) return;
        setError(null);
        try {
          await save.mutateAsync({ current: m, next: v });
          await run(async () => undefined, { success: t("tally.map.saved") });
        } catch (err) {
          setError(isConflictError(err) ? t("tally.map.conflict") : errorText(err));
        }
      }}
    >
      <fieldset className="m-0 grid gap-3 border-0 p-0 md:grid-cols-2">
        <legend className="mb-2 text-[13px] font-semibold text-ink">{t("tally.map.vouchers")}</legend>
        {VOUCHERS.map((k) => (
          <TextInput key={k} label={tx(`tally.kinds.${k}`)} value={v.voucher_types[k]} onChange={(x) => setV((s) => ({ ...s, voucher_types: { ...s.voucher_types, [k]: x } }))} disabled={!canManage} error={errors[`voucher_types.${k}`] ? t("tally.map.nameError") : undefined} />
        ))}
      </fieldset>
      <fieldset className="m-0 grid gap-3 border-0 p-0 md:grid-cols-2">
        <legend className="mb-2 text-[13px] font-semibold text-ink">{t("tally.map.ledgers")}</legend>
        {LEDGERS.map((k) => (
          <TextInput key={k} label={tx(`tally.ledgers.${k}`)} value={v.ledgers[k]} onChange={(x) => setV((s) => ({ ...s, ledgers: { ...s.ledgers, [k]: x } }))} disabled={!canManage} error={errors[`ledgers.${k}`] ? t("tally.map.nameError") : undefined} />
        ))}
      </fieldset>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <RadioGroup
            label={t("tally.map.parties")}
            value={v.party_ledgers}
            onChange={(x) => setV((s) => ({ ...s, party_ledgers: x }))}
            disabled={!canManage}
            options={[
              { value: "per_party", label: t("tally.map.perParty"), description: t("tally.map.perPartyHelp") },
              { value: "single", label: t("tally.map.single"), description: t("tally.map.singleHelp") },
            ]}
          />
          {v.party_ledgers === "single" && <TextInput label={t("tally.map.singleLedger")} value={v.single_party_ledger ?? ""} onChange={(x) => setV((s) => ({ ...s, single_party_ledger: x }))} disabled={!canManage} error={errors.single_party_ledger ? t("tally.map.nameError") : undefined} />}
        </div>
        <div className="flex flex-col gap-3">
          <TextInput label={t("tally.map.costCentre")} value={v.cost_centre ?? ""} onChange={(x) => setV((s) => ({ ...s, cost_centre: x || null }))} disabled={!canManage} hint={t("tally.map.costCentreHelp")} />
          <Switch checked={v.auto_sync} onChange={(x) => setV((s) => ({ ...s, auto_sync: x }))} disabled={!canManage} label={t("tally.map.auto")} description={t("tally.map.autoHelp")} />
        </div>
      </div>
      {error && (
        <p role="alert" className="m-0 text-[12.5px] text-block-ink">
          {error}
        </p>
      )}
      {canManage && (
        <div className="flex justify-end gap-2">
          {dirty && (
            <Button variant="secondary" onClick={() => setV(mappingBody(m))}>
              {t("tally.map.discard")}
            </Button>
          )}
          <Button type="submit" variant="primary" disabled={!dirty} loading={save.isPending}>
            {t("tally.map.save")}
          </Button>
        </div>
      )}
    </form>
  );
}

function Bridge({ canManage }: { canManage: boolean }) {
  const { t } = useDataT();
  const create = useCreateBridgeKey();
  const run = useRun();
  const [key, setKey] = useState<{ key: string; expires_at: string } | null>(null);
  const [copied, setCopied] = useState(false);
  return (
    <Panel as="section" aria-labelledby="bridge-h">
      <PanelHead title={<span id="bridge-h">{t("tally.bridgeSetup.title")}</span>} meta={t("tally.bridgeSetup.meta")} />
      <ol className="m-0 flex list-decimal flex-col gap-3 p-4 ps-9 text-[13px] text-ink-2">
        <li>
          {t("tally.bridgeSetup.step1")}{" "}
          <a href="/downloads/eximflow-tally-bridge.msi" className="hit-y inline-flex items-center gap-1 text-action hover:underline">
            <IconDownload size={12} />
            {t("tally.bridgeSetup.download")}
          </a>
        </li>
        <li>
          {t("tally.bridgeSetup.step2")}
          {canManage && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {key ? (
                <>
                  <code className="mono rounded-control bg-subtle px-2.5 py-1.5 text-[13px] text-ink">{key.key}</code>
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<IconCopy size={12} />}
                    onClick={async () => {
                      try {
                        await navigator.clipboard?.writeText(key.key);
                      } catch {
                        /* the key is on screen */
                      }
                      setCopied(true);
                    }}
                  >
                    {copied ? t("tally.bridgeSetup.copied") : t("tally.bridgeSetup.copy")}
                  </Button>
                  <span className="text-[12px] text-ink-4">{t("tally.bridgeSetup.expires", { when: formatRelative(key.expires_at) })}</span>
                </>
              ) : (
                <Button size="sm" variant="secondary" loading={create.isPending} onClick={async () => setKey((await run(() => create.mutateAsync())) ?? null)}>
                  {t("tally.bridgeSetup.createKey")}
                </Button>
              )}
            </div>
          )}
        </li>
        <li>{t("tally.bridgeSetup.step3")}</li>
      </ol>
    </Panel>
  );
}
