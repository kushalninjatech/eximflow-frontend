"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useNavCounts } from "@/lib/api/me";
import { demoTenant, demoUser } from "@/lib/auth/session";
import { cn } from "@/lib/cn";
import { IconSearch } from "@/components/ui/icons";
import { Avatar } from "@/components/ui/primitives";
import { LogoMark, Wordmark } from "./logo";
import { automationNav, isActive, primaryNav, settingsNav, type NavItem } from "./nav";
import { useCommandPalette } from "./command-palette";

function NavLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const { data: counts } = useNavCounts();
  const active = isActive(pathname, item.href);
  const n = item.count && counts ? counts[item.count] : undefined;
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-[34px] items-center gap-2.5 rounded-control px-2.5 text-[13.5px] transition-colors",
        active ? "bg-white font-medium text-ink shadow-raise hover:text-ink" : "text-ink-2 hover:bg-hover hover:text-ink",
      )}
    >
      {item.ai ? (
        <span aria-hidden="true" className={cn("size-4 rounded-[5px] bg-gradient-to-br", item.ai === "purser" ? "from-ai-cyan via-ai-blue to-ai-coral" : "from-ai-cyan to-ai-coral")} />
      ) : (
        Icon && <Icon />
      )}
      {item.label}
      {n !== undefined && n > 0 &&
        (item.urgent ? (
          <span className="ml-auto rounded-[10px] bg-ai px-[7px] py-px text-[11.5px] font-semibold text-white" aria-label={`${n} waiting`}>{n}</span>
        ) : (
          <span className="ml-auto text-[12px] text-ink-5">{n}</span>
        ))}
    </Link>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const palette = useCommandPalette();
  return (
    <nav aria-label="Primary" className="sticky top-0 hidden h-screen w-[224px] shrink-0 flex-col gap-0.5 overflow-y-auto px-2.5 py-3.5 shell:flex">
      <Link href="/" aria-label="EximFlow home" className="flex items-center gap-2 px-2 pb-2.5 pt-1.5">
        <LogoMark id="sb" />
        <Wordmark />
      </Link>
      <button type="button" className="press mb-2.5 flex h-8 items-center gap-2 rounded-control border border-control bg-white px-2 text-left text-[13px] text-ink-2" aria-label={`Workspace: ${demoTenant.name}`}>
        <span className="flex size-[18px] items-center justify-center rounded-[5px] bg-ink text-[10px] font-semibold text-white">{demoTenant.initial}</span>
        <span className="flex-1 font-medium">{demoTenant.name}</span>
        <span className="text-[11px] text-ink-5">▾</span>
      </button>
      <button type="button" onClick={palette.open} className="press mb-2 flex h-[34px] items-center gap-2 rounded-control border border-control bg-white px-2.5 text-[13px] text-ink-4">
        <IconSearch size={14} />
        Search or ask
        <span className="mono ml-auto text-[11px]">⌘K</span>
      </button>
      {primaryNav.map((item) => (
        <NavLink key={item.href} item={item} pathname={pathname} />
      ))}
      <div className="mx-2.5 mb-1 mt-4 text-[11.5px] font-medium text-ink-5">Automation</div>
      {automationNav.map((item) => (
        <NavLink key={item.href} item={item} pathname={pathname} />
      ))}
      <div className="mt-auto" />
      <NavLink item={settingsNav} pathname={pathname} />
      <div className="flex items-center gap-2.5 px-2 pb-0.5 pt-2.5">
        <Avatar initials={demoUser.initials} className="size-[26px] text-[11px]" />
        <span className="text-[13px]">{demoUser.name}</span>
      </div>
    </nav>
  );
}
