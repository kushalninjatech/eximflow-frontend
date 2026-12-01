import { AiAssistMount } from "@/components/ai-assist/purser-tab";
import { AppShell } from "@/components/shell/app-shell";

/** App shell: sidebar (≥ 900 px) or bottom tabs, glass top bar, assist panel, and the panel every screen renders into. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <AppShell>
      <AiAssistMount />
      {children}
    </AppShell>
  );
}
