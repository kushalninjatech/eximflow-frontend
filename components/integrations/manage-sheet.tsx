"use client";

import { useState } from "react";
import type { Integration } from "@/lib/api/integrations/legacy";
import { useNow } from "@/lib/use-now";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/overlay";
import { Pill } from "@/components/ui/primitives";
import { Glyph, Spinner } from "./integration-card";
import { STATUS, ago, syncStamp } from "./view";
import type { IntegrationActions } from "./use-actions";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-line-soft py-2.5 text-[13px] last:border-b-0">
      <dt className="text-ink-4">{label}</dt>
      <dd className="m-0 min-w-0 text-right text-ink-2">{children}</dd>
    </div>
  );
}

/** Details, health and controls for one connection. */
export function ManageSheet({ i, onClose, actions }: { i: Integration | null; onClose: () => void; actions: IntegrationActions }) {
  const now = useNow(30_000);
  const [confirming, setConfirming] = useState(false);
  const close = () => {
    setConfirming(false);
    onClose();
  };
  if (!i) return null;
  const connecting = actions.connecting.has(i.provider);
  const syncing = actions.syncing.has(i.provider);
  const st = STATUS[connecting ? "connecting" : i.status];
  const live = i.status === "connected" || i.status === "needs_attention";

  return (
    <Sheet
      open
      onClose={close}
      title={
        <span className="flex items-center gap-2.5">
          <Glyph initials={i.initials} dark={i.featured} />
          <span className="min-w-0 truncate">{i.name}</span>
        </span>
      }
    >
      <div className="flex flex-col gap-5 px-5 py-4">
        <p className="m-0 text-[13px] leading-normal text-ink-3">{i.description}</p>

        <dl className="m-0">
          <Row label="Status"><Pill tone={st.tone}>{st.label}</Pill></Row>
          <Row label="Connection">{i.via}</Row>
          {i.account && <Row label={i.featured ? "Company" : "Connected as"}><span className="mono">{i.account}</span></Row>}
          <Row label="Last sync">
            <span className="mono" suppressHydrationWarning>{i.last_sync ? `${syncStamp(i.last_sync, now)} · ${ago(i.last_sync, now)}` : "Not yet"}</span>
          </Row>
          {i.summary && i.status === "connected" && <Row label="Health">{i.summary}</Row>}
        </dl>

        {i.error && (
          <div role="alert" className="rounded-[9px] border border-warn-line bg-warn-tint px-3 py-2.5 text-[13px] text-warn-ink">
            <div className="font-medium">Last check failed · {syncStamp(i.error.at, now)}</div>
            <div className="mt-0.5">{i.error.message}</div>
          </div>
        )}

        <section aria-labelledby="scopes-h">
          <h3 id="scopes-h" className="m-0 mb-2 text-[12.5px] font-medium text-ink-4">What it can do</h3>
          <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-[13px] text-ink-2">
            {i.scopes.map((s) => <li key={s}>{s}</li>)}
          </ul>
        </section>

        <section aria-labelledby="used-h">
          <h3 id="used-h" className="m-0 mb-2 text-[12.5px] font-medium text-ink-4">Used by</h3>
          <div className="flex flex-wrap gap-1.5">
            {i.used_by.map((u) => <span key={u} className="rounded-[10px] bg-canvas px-2 py-0.5 text-[11.5px] text-ink-2">{u}</span>)}
          </div>
        </section>

        <p className="m-0 text-[12.5px] text-ink-4">Nothing is sent from a connected account without an approval rule.</p>

        <div className="flex flex-wrap gap-2 border-t border-line-soft pt-4">
          {i.status === "connected" && (
            <Button variant="secondary" disabled={syncing} onClick={() => actions.sync(i)} className="max-md:h-11">
              {syncing && <Spinner />}
              {syncing ? "Syncing…" : "Sync now"}
            </Button>
          )}
          {(i.status === "needs_attention" || i.status === "not_connected") && (
            <Button variant="primary" disabled={connecting} onClick={() => actions.connect(i)} className="max-md:h-11">
              {connecting && <Spinner />}
              {connecting ? "Connecting…" : i.status === "needs_attention" ? "Reconnect" : "Connect"}
            </Button>
          )}
          {live && !i.built_in && !confirming && (
            <Button variant="danger" onClick={() => setConfirming(true)} className="ml-auto max-md:h-11">Disconnect</Button>
          )}
        </div>

        {confirming && (
          <div role="group" aria-label="Confirm disconnect" className="flex flex-col gap-3 rounded-[9px] border border-block-line bg-block-tint px-3 py-3 text-[13px] text-block-ink">
            <span>
              Disconnect {i.name}? {i.used_by.join(" and ")} will stop using it. Nothing already imported is deleted.
            </span>
            <span className="flex flex-wrap gap-2">
              <Button
                variant="danger"
                disabled={actions.disconnecting}
                className="max-md:h-11"
                onClick={async () => {
                  if (await actions.disconnect(i)) setConfirming(false);
                }}
              >
                {actions.disconnecting ? "Disconnecting…" : `Disconnect ${i.name}`}
              </Button>
              <Button variant="secondary" className="max-md:h-11" onClick={() => setConfirming(false)}>Keep connected</Button>
            </span>
          </div>
        )}
      </div>
    </Sheet>
  );
}
