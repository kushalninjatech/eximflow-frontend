"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment } from "react";
import { cn } from "@/lib/cn";
import { crumbsForPath } from "./nav";
import { ShellIcon } from "./nav-icons";
import { useShell } from "./shell-context";
import { useT } from "./i18n";

/** Ship › Shipments › EXP-0418 for the current path; the page can name the last crumb with useBreadcrumb(). */
export function Breadcrumbs({ className }: { className?: string }) {
  const t = useT("shell");
  const pathname = usePathname();
  const { crumb } = useShell();
  const trail = crumbsForPath(pathname);
  if (crumb && trail.length) {
    const last = trail[trail.length - 1];
    if (last.literal) trail[trail.length - 1] = { ...last, label: crumb, mono: /^[A-Z]{2,5}[-/ ]?\d/.test(crumb) };
    else trail.push({ label: crumb, literal: true });
  }
  if (!trail.length) return <div className={className} />;
  return (
    <nav aria-label={t("topbar.breadcrumb")} className={cn("min-w-0", className)}>
      <ol className="m-0 flex min-w-0 list-none items-center gap-1 p-0 text-[13px]">
        {trail.map((c, i) => {
          const last = i === trail.length - 1;
          const label = c.literal ? c.label : t(c.label);
          // On narrow bars the group ("Ship") goes first.
          const drop = trail.length > 2 && (i === 0 || i === 1) ? "max-[1100px]:hidden" : "";
          return (
            <Fragment key={i}>
              {i > 0 && (
                <li aria-hidden="true" className={cn("flex shrink-0 text-ink-6", i === 1 && drop)}>
                  <ShellIcon name="chevronRight" size={13} />
                </li>
              )}
              <li className={cn("min-w-0", !last && "shrink-0", i === 0 && drop)}>
                {c.href && !last ? (
                  <Link href={c.href} className="block truncate rounded-[5px] px-1 py-0.5 text-ink-3 pointer-coarse:py-3 transition-colors hover:bg-hover hover:text-ink">
                    {label}
                  </Link>
                ) : (
                  <span aria-current={last ? "page" : undefined} className={cn("block truncate px-1 py-0.5", last ? "font-medium text-ink" : "text-ink-3", c.mono && "mono text-[12.5px]")}>
                    {label}
                  </span>
                )}
              </li>
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
