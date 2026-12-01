import { CommandPaletteProvider } from "@/components/shell/command-palette";
import { MobileNav } from "@/components/shell/mobile-nav";
import { Sidebar } from "@/components/shell/sidebar";

/** App shell: sidebar (≥900px) or bottom tabs, and the white panel every screen renders into. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <CommandPaletteProvider>
      <div className="flex min-h-screen bg-canvas">
        <Sidebar />
        <main className="min-w-0 flex-1 pb-[72px] shell:p-2 shell:pl-0">
          <div className="flex min-h-[calc(100vh-72px)] flex-col bg-white shell:min-h-[calc(100vh-16px)] shell:rounded-panel shell:border shell:border-line shell:shadow-[0_1px_2px_rgb(24_24_27/0.04)]">
            {children}
          </div>
        </main>
        <MobileNav />
      </div>
    </CommandPaletteProvider>
  );
}
