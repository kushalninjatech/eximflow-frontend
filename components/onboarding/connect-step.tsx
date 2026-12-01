"use client";

import Link from "next/link";
import { useImperativeHandle, type Ref } from "react";
import { errorMessage } from "@/lib/api/core";
import { useConnect, useConnections, type ChannelProvider } from "@/lib/api/onboarding/legacy";
import { cn } from "@/lib/cn";
import { IconCheck } from "@/components/ui/icons";
import { ErrorState, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { StepHeading } from "./step-heading";
import type { StepHandle } from "./steps";

const CHANNELS: { provider: ChannelProvider; abbr: string; name: string; detail: string; tile: string }[] = [
  { provider: "gmail", abbr: "GM", name: "Gmail", detail: "Read shipment email; send approved drafts", tile: "bg-block-tint text-block-ink" },
  { provider: "outlook", abbr: "OL", name: "Outlook", detail: "For Microsoft 365 teams", tile: "bg-action-tint text-action" },
  { provider: "whatsapp", abbr: "WA", name: "WhatsApp Business", detail: "A dedicated business number", tile: "bg-ok-tint text-ok-ink" },
];

export function ConnectStep({ ref }: { ref?: Ref<StepHandle> }) {
  const conns = useConnections();
  const connect = useConnect();
  const toast = useToast();

  useImperativeHandle(ref, () => ({ submit: async () => true }));

  return (
    <section className="flex animate-up flex-col gap-5">
      <StepHeading title="Connect where your shipments live">
        Used to sort messages and documents into the right shipment. Nothing is sent without your approval.
      </StepHeading>
      {conns.isError ? (
        <ErrorState error={conns.error} onRetry={() => conns.refetch()} />
      ) : (
        <ul className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(min(100%,240px),1fr))] gap-3 p-0">
          {CHANNELS.map((c) => {
            const conn = conns.data?.find((x) => x.provider === c.provider);
            const on = conn?.status === "connected";
            const pending = connect.isPending && connect.variables === c.provider;
            return (
              <li key={c.provider} className={cn("lift flex flex-col gap-2.5 rounded-card border p-4", on ? "border-ok-line" : "border-hairline")}>
                <div className="flex items-center justify-between">
                  <span aria-hidden="true" className={cn("mono flex size-9 items-center justify-center rounded-[9px] text-[12px] font-semibold", c.tile)}>
                    {c.abbr}
                  </span>
                  {on && (
                    <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-ok-ink">
                      <IconCheck size={13} /> Connected
                    </span>
                  )}
                </div>
                <div className="font-semibold">{c.name}</div>
                <div className="text-[12.5px] text-ink-4">{on && conn?.account ? conn.account : c.detail}</div>
                {conns.isLoading ? (
                  <Skeleton className="h-[34px]" />
                ) : on ? (
                  <Link
                    href="/integrations"
                    className="press mt-auto flex h-11 items-center justify-center rounded-control border border-control bg-white text-[13px] font-medium text-ink-2 hover:bg-subtle hover:text-ink md:h-[34px]"
                  >
                    Manage<span className="sr-only"> {c.name}</span>
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() =>
                      connect.mutate(c.provider, {
                        onSuccess: (r) => toast(`${c.name} connected${r.account ? ` · ${r.account}` : ""}`),
                        onError: (e) => toast(errorMessage(e), { tone: "block" }),
                      })
                    }
                    className="press mt-auto h-11 rounded-control bg-ink text-[13px] font-medium text-white hover:bg-navy disabled:opacity-60 md:h-[34px]"
                  >
                    {pending ? "Connecting…" : <>Connect<span className="sr-only"> {c.name}</span></>}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
