"use client";

/** The AI-off state (hard rule 12): what's off, why, and the manual way. Owners and admins can turn it back on. */
import Link from "next/link";
import type { ReactNode } from "react";
import { usePauseAll } from "@/lib/api/automations";
import { useErrorText } from "@/lib/i18n/errors";
import { AiMark } from "@/components/ai";
import { Button, useToast } from "@/components/ui";
import { isOwnerOrAdmin, useActor, useAiT } from "./shared";

export interface ManualLink {
  href: string;
  label: string;
}

export function AiOffState({ feature, reason, manual, links = [], children }: { feature: string; reason?: string | null; manual?: string | null; links?: ManualLink[]; children?: ReactNode }) {
  const { t } = useAiT();
  const actor = useActor();
  const resume = usePauseAll();
  const toast = useToast();
  const errorText = useErrorText();
  return (
    <div role="status" className="mx-auto flex max-w-[560px] flex-col items-center gap-3 px-6 py-16 text-center" data-ai-off>
      <span className="flex size-11 items-center justify-center rounded-full border border-line bg-subtle grayscale">
        <AiMark size={18} />
      </span>
      <h2 className="m-0 text-[17px] font-semibold text-ink">{t("off.title")}</h2>
      <p className="m-0 text-[13.5px] leading-5 text-ink-3">{t("off.body", { feature })}</p>
      {reason && <p className="m-0 text-[12.5px] text-ink-4">{reason}</p>}
      {manual && (
        <p className="m-0 rounded-control border border-hairline bg-subtle px-3 py-2 text-[13px] text-ink-2">
          <span className="font-medium">{t("common.manualWay")}: </span>
          {manual}
        </p>
      )}
      {links.length > 0 && (
        <nav aria-label={t("off.manual")} className="flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-[13px]">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="font-medium">
              {l.label}
            </Link>
          ))}
        </nav>
      )}
      {children}
      {isOwnerOrAdmin(actor.role) && (
        <Button
          variant="secondary"
          className="mt-2"
          loading={resume.isPending}
          onClick={() =>
            resume.mutate(false, {
              onSuccess: () => toast(t("off.turnedOn"), { tone: "ok" }),
              onError: (e) => toast(errorText(e), { tone: "block" }),
            })
          }
        >
          {t("off.turnOn")}
        </Button>
      )}
    </div>
  );
}
