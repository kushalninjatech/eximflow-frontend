import { FocusShell } from "@/components/shell/focus-shell";

/** Full-screen work surfaces without the sidebar. Screens render their own FocusBar (components/shell/focus-shell). */
export default function FocusLayout({ children }: LayoutProps<"/">) {
  return (
    <FocusShell>
      <div className="min-h-dvh">{children}</div>
    </FocusShell>
  );
}
