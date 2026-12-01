import { notFound } from "next/navigation";
import { CommandPaletteProvider } from "@/components/shell/command-palette";
import { MobileNav } from "@/components/shell/mobile-nav";
import { Sidebar } from "@/components/shell/sidebar";
import { PatternsNav } from "@/components/patterns/demo/patterns-nav";

/** Dev catalogue for the shared patterns (W-01…W-14). Inside the app shell so the demos look like real screens. */
export default function PatternsLayout({ children }: LayoutProps<"/ui/patterns">) {
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_DEV_CATALOGUE !== "1") notFound();
  return (
    <CommandPaletteProvider>
      <div className="flex min-h-screen bg-canvas">
        <Sidebar />
        <main className="min-w-0 flex-1 pb-[72px] shell:p-2 shell:pl-0">
          <div className="flex min-h-[calc(100vh-72px)] flex-col bg-panel shell:min-h-[calc(100vh-16px)] shell:rounded-panel shell:border shell:border-line shell:shadow-[0_1px_2px_rgb(24_24_27/0.04)]">
            <PatternsNav />
            {children}
          </div>
        </main>
        <MobileNav />
      </div>
    </CommandPaletteProvider>
  );
}
