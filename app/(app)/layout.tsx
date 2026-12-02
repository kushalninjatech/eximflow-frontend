import { AiAssistMount } from "@/components/ai-assist/purser-tab";
import { AppShell } from "@/components/shell/app-shell";
import { AiActivityAssist } from "@/components/ai-ops/activity/activity-feed";

/** App shell: sidebar (≥ 900 px) or bottom tabs, glass top bar, assist panel, and the panel every screen renders into. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <AppShell>
      <AiActivityAssist />
      <AiAssistMount />
      {children}
    </AppShell>
  );
}
