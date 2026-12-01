"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { PageBody, PageHeader } from "@/components/shell/panel";
import { Segmented } from "@/components/ui/primitives";
import { CompanyTab } from "./company-tab";
import { TeamTab } from "./team-tab";
import { LimitsTab } from "./limits-tab";
import { NumberingTab } from "./numbering-tab";
import { BillingTab } from "./billing-tab";
import { AuditTab } from "./audit-tab";
import { SecurityTab } from "./security-tab";

export const SETTINGS_TABS = [
  { key: "company", label: "Company" },
  { key: "team", label: "Team & roles" },
  { key: "limits", label: "Approval limits" },
  { key: "numbering", label: "Numbering" },
  { key: "billing", label: "Billing" },
  { key: "audit", label: "Audit log" },
  { key: "security", label: "Security & data" },
] as const;

export type SettingsTab = (typeof SETTINGS_TABS)[number]["key"];

export function isSettingsTab(v: string | null): v is SettingsTab {
  return SETTINGS_TABS.some((t) => t.key === v);
}

/** Reads `?tab=`; must render inside <Suspense> (useSearchParams). */
export function SettingsScreen() {
  const params = useSearchParams();
  const pathname = usePathname();
  const raw = params.get("tab");
  const tab: SettingsTab = isSettingsTab(raw) ? raw : "company";

  const pick = (k: SettingsTab) => {
    const next = new URLSearchParams(params.toString());
    next.set("tab", k);
    // Native history keeps useSearchParams in sync without a server round-trip (Next docs: linking-and-navigating).
    window.history.replaceState(null, "", `${pathname}?${next.toString()}`);
  };

  const label = SETTINGS_TABS.find((t) => t.key === tab)?.label;

  return (
    <>
      <PageHeader
        title="Settings"
        actions={<Segmented label="Settings sections" items={SETTINGS_TABS.map((t) => ({ key: t.key, label: t.label }))} value={tab} onChange={pick} />}
      />
      <PageBody width="narrow">
        <div role="tabpanel" aria-label={label} key={tab} className="flex animate-up flex-col gap-5">
          {tab === "company" && <CompanyTab />}
          {tab === "team" && <TeamTab />}
          {tab === "limits" && <LimitsTab />}
          {tab === "numbering" && <NumberingTab />}
          {tab === "billing" && <BillingTab />}
          {tab === "audit" && <AuditTab />}
          {tab === "security" && <SecurityTab />}
        </div>
      </PageBody>
    </>
  );
}

export function SettingsFallback() {
  return (
    <>
      <PageHeader title="Settings" />
      <PageBody width="narrow">
        <span className="block h-6 w-40 animate-pulse rounded-md bg-canvas" aria-hidden="true" />
      </PageBody>
    </>
  );
}
