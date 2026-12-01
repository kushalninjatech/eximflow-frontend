"use client";

// POR-02…06 portal frame: the slim top bar (the sending company, the person and their company, language, sign
// out) and the tabs the person's kind may use. Access states (paused, ended) replace the page with no data.
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/cn";
import { DropdownMenu, Select, Skeleton } from "@/components/ui";
import { IconClock, IconLock, IconUser } from "@/components/ui/icons";
import { ErrorPanel } from "@/components/patterns";
import { useT } from "@/lib/i18n";
import { getApiMode } from "@/lib/api/core/config";
import { isApiError } from "@/lib/api/core/errors";
import { setPortalMockViewer, usePortalSession, type ExternalUserKind, type PortalSession } from "@/lib/api/portals";
import { GoneState, LanguageSwitch, PoweredBy, PublicHeader, useViewerFormat } from "./kit";

export type PortalTab = "shipments" | "orders" | "documents" | "invoices" | "purchase_orders";

export function tabsFor(s: PortalSession): PortalTab[] {
  const c = s.capabilities;
  const out: PortalTab[] = [];
  if (c.orders) out.push("orders");
  if (c.shipments) out.push("shipments");
  if (c.orders && c.shipments) out.push("documents");
  if (c.invoices) out.push("invoices");
  if (c.purchase_orders) out.push("purchase_orders");
  return out;
}

const KINDS: ExternalUserKind[] = ["forwarder", "cha", "buyer", "supplier"];

/** Mock mode only: look at the portal as another kind of outside person (the demo's stand-in for their sign-in). */
function ViewAs({ kind }: { kind: ExternalUserKind }) {
  const t = useT("portals");
  const router = useRouter();
  const qc = useQueryClient();
  return (
    <Select
      label={t("portal.viewAs")}
      labelHidden
      size="sm"
      value={kind}
      onChange={(v) => {
        document.cookie = `ef_portal_viewer=${v}; path=/; max-age=${60 * 60 * 24 * 30}; samesite=lax`;
        setPortalMockViewer(v as ExternalUserKind);
        void qc.resetQueries({ queryKey: ["portal"] });
        router.push("/portal");
      }}
      options={KINDS.map((k) => ({ value: k, label: t("portal.viewAsKind", { kind: t(`portal.kind.${k}`) }) }))}
      className="w-48 max-md:hidden"
    />
  );
}

export function PortalFrame({ active: activeProp, children, title }: { active?: PortalTab | "auto"; children: (session: PortalSession) => ReactNode; title?: string }) {
  const t = useT("portals");
  const params = useSearchParams();
  const q = usePortalSession();
  const [signedOut, setSignedOut] = useState(false);
  const s = q.data;
  useViewerFormat(s?.user.language);

  if (signedOut)
    return (
      <div className="flex min-h-dvh flex-col" data-screen="POR-02">
        <GoneState icon={<IconUser size={20} />} title={t("portal.signedOutTitle")} body={t("portal.signedOutBody")} />
        <PoweredBy />
      </div>
    );

  if (q.error) {
    const code = isApiError(q.error) ? q.error.code : undefined;
    return (
      <div className="flex min-h-dvh flex-col" data-screen="POR-02">
        {code === "portal_suspended" ? (
          <GoneState icon={<IconClock size={20} />} title={t("portal.suspendedTitle")} body={t("portal.suspended")} />
        ) : code === "portal_access_ended" ? (
          <GoneState icon={<IconLock size={20} />} title={t("portal.endedTitle")} body={t("portal.ended")} />
        ) : (
          <main className="mx-auto w-full max-w-[720px] px-4 py-16">
            <h1 className="sr-only">{t("portal.title")}</h1>
            <ErrorPanel error={q.error} onRetry={() => q.refetch()} />
          </main>
        )}
        <PoweredBy />
      </div>
    );
  }

  if (!s)
    return (
      <div className="flex min-h-dvh flex-col" aria-busy="true">
        <PublicHeader company="…" />
        <main className="mx-auto flex w-full max-w-[1080px] flex-col gap-4 px-4 py-6 md:px-6">
          <h1 className="sr-only">{t("portal.title")}</h1>
          <Skeleton className="h-10 w-72" />
          <Skeleton className="h-64" rounded="card" />
        </main>
      </div>
    );

  const tabs = tabsFor(s);
  const requested = params.get("tab") as PortalTab | null;
  const active = activeProp === "auto" ? (requested && tabs.includes(requested) ? requested : tabs[0]) : activeProp;
  const mock = getApiMode() === "mock";
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader company={s.workspace.name} country={s.workspace.country} logo={s.workspace.logo_url} subtitle={t("portal.subtitle", { kind: t(`portal.kind.${s.user.kind}`), company: s.party.name })}>
        {mock && <ViewAs kind={s.user.kind} />}
        <LanguageSwitch className="max-sm:w-28" />
        <DropdownMenu
          label={t("portal.account")}
          trigger={
            <button type="button" aria-label={t("portal.accountOf", { name: s.user.name })} className="press flex size-8 items-center justify-center rounded-full bg-subtle text-[12px] font-semibold text-ink-2 hover:bg-line max-md:size-11">
              {s.user.name
                .split(/\s+/)
                .slice(0, 2)
                .map((w) => w[0])
                .join("")}
            </button>
          }
          items={[
            { key: "who", kind: "label", label: `${s.user.name} · ${s.party.name}` },
            { key: "email", kind: "label", label: s.user.email },
            { key: "sep", kind: "separator" },
            {
              key: "out",
              label: t("portal.signOut"),
              onSelect: () => {
                document.cookie = "ef_portal_viewer=; path=/; max-age=0";
                setSignedOut(true);
              },
            },
          ]}
        />
      </PublicHeader>
      {tabs.length > 1 && (
        <nav aria-label={t("portal.navLabel")} className="border-b border-hairline bg-panel">
          <ul className="mx-auto m-0 flex w-full max-w-[1080px] list-none gap-1 overflow-x-auto px-4 p-0 [scrollbar-width:none] md:px-6">
            {tabs.map((tab) => (
              <li key={tab}>
                <Link
                  href={`/portal?tab=${tab}`}
                  aria-current={active === tab ? "page" : undefined}
                  className={cn(
                    "relative inline-flex h-11 items-center whitespace-nowrap px-3 text-[13.5px] transition-colors",
                    active === tab ? "font-medium text-ink after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-ink" : "text-ink-3 hover:text-ink",
                  )}
                >
                  {t(`portal.nav.${tab === "purchase_orders" ? "purchaseOrders" : tab}`)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <main className="mx-auto flex w-full max-w-[1080px] flex-1 flex-col gap-4 px-4 py-6 md:px-6 md:py-8">
        {title && <h1 className="m-0 text-[22px] font-semibold tracking-[-0.015em] text-ink">{title}</h1>}
        {children(s)}
      </main>
      <PoweredBy />
    </div>
  );
}
