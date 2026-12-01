import type { ReactNode, SVGProps } from "react";

/**
 * Navigation and shell icons: one stroke set (1.8 px on a 24 grid, round caps) matching components/ui/icons.
 * Direction icons carry `rtl:-scale-x-100` where they point.
 */
export type ShellIconProps = SVGProps<SVGSVGElement> & { size?: number };

function I({ size = 16, strokeWidth = 1.8, children, ...rest }: ShellIconProps & { children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...rest}>
      {children}
    </svg>
  );
}

const paths = {
  home: <path d="M4 11.5 12 5l8 6.5M6.5 9.5V19h11V9.5M10 19v-5h4v5" />,
  pulse: <path d="M3 12h4l3-8 4 16 3-8h4" />,
  tasks: (
    <>
      <path d="M9 6h11M9 12h11M9 18h11" />
      <path d="m3.5 6 1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17" />
    </>
  ),
  inbox: <path d="M4 13.5 6.5 5h11l2.5 8.5V19H4zM4 13.5h4.5l1 2h5l1-2H20" />,
  bell: <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" />,
  calendar: (
    <>
      <rect x="4" y="5.5" width="16" height="14.5" rx="2" />
      <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
    </>
  ),
  activity: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  pipeline: <path d="M4 5h16l-6 7v6l-4 2v-8z" />,
  enquiry: (
    <>
      <path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 20 12z" />
      <path d="M10 10a2 2 0 1 1 2.8 1.8c-.5.3-.8.7-.8 1.2M12 15.5h.01" />
    </>
  ),
  quote: <path d="M7 3.5h7l5 5V20.5H7zM14 3.5v5h5M10 13h6M10 16.5h4" />,
  order: <path d="M8 4h8v3H8zM6 5.5H5v15h14v-15h-1M8.5 12l2 2 4-4M8.5 17h7" />,
  po: (
    <>
      <path d="M3.5 7.5 12 3.5l8.5 4v9L12 20.5l-8.5-4z" />
      <path d="M3.5 7.5 12 11.5l8.5-4M12 11.5v9" />
    </>
  ),
  receipt: <path d="M5 8.5V20h14V8.5M3.5 4.5h17v4h-17zM10 12.5h4" />,
  stock: <path d="M4 20V9l8-5 8 5v11M8 20v-7h8v7M8 16.5h8" />,
  rfq: <path d="M4 6h10M4 12h7M4 18h10M17 8l3 3-3 3M20 11h-5" />,
  ship: <path d="M3 16.5h18l-2.2 4H5.2zM6 16.5V9.5h12v7M9.5 9.5v-4h5v4" />,
  doc: <path d="M7 3.5h7l5 5V20.5H7zM14 3.5v5h5" />,
  customs: (
    <>
      <path d="M12 3.5 19.5 7v4.5c0 4.5-3.2 7.8-7.5 9-4.3-1.2-7.5-4.5-7.5-9V7z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  lc: <path d="M3.5 9.5 12 4.5l8.5 5M5.5 9.5v8M10 9.5v8M14 9.5v8M18.5 9.5v8M3.5 20h17" />,
  bank: <path d="M7 3.5h10v17H7zM10 8h4M10 12h4M10 16h2" />,
  compliance: (
    <>
      <rect x="4" y="5.5" width="16" height="14.5" rx="2" />
      <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M9 15l2 2 4-4" />
    </>
  ),
  claims: <path d="M12 3.5 21 19.5H3zM12 10v4.5M12 17.2h.01" />,
  cash: (
    <>
      <rect x="3" y="6.5" width="18" height="11" rx="2" />
      <circle cx="12" cy="12" r="2.3" />
      <path d="M6.5 12h.01M17.5 12h.01" />
    </>
  ),
  invoice: <path d="M6 3.5h12v17l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3-2 1.3zM9 8h6M9 11.5h6M9 15h3.5" />,
  receiptMoney: (
    <>
      <path d="M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17z" />
      <path d="M12 7.5v9M9.5 14.5h3.75a1.75 1.75 0 0 0 0-3.5h-2.5a1.75 1.75 0 0 1 0-3.5H14.5" />
    </>
  ),
  proceeds: <path d="M4 17.5 9.5 12l3.5 3.5 7-7M15 8.5h5v5" />,
  incentive: (
    <>
      <circle cx="12" cy="9.5" r="5.5" />
      <path d="M8.5 14 7 21l5-2.5 5 2.5-1.5-7" />
    </>
  ),
  costs: <path d="M4 7.5h16M4 12h16M4 16.5h10M17.5 15v5M15 17.5h5" />,
  forwards: <path d="M4 8h13l-3-3M20 16H7l3 3" />,
  licence: (
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="2" />
      <circle cx="9" cy="11" r="2" />
      <path d="M6 16c.6-1.6 1.7-2.4 3-2.4s2.4.8 3 2.4M14.5 10h3M14.5 13.5h3" />
    </>
  ),
  parties: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20c0-3 3-5 6-5s6 2 6 5M17 11a3 3 0 0 0 0-6M21 20c0-2-1-4-3-5" />
    </>
  ),
  product: <path d="M20.5 8 12 3.5 3.5 8v8l8.5 4.5 8.5-4.5zM3.5 8 12 12.5 20.5 8M12 12.5v8" />,
  price: (
    <>
      <path d="M3.5 12.5V4.5h8l9 9-8 8z" />
      <circle cx="8" cy="9" r="1.4" />
    </>
  ),
  reports: <path d="M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-3M20 16V6" />,
  dashboards: (
    <>
      <rect x="3.5" y="3.5" width="7" height="9" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="5" rx="1.5" />
      <rect x="13.5" y="11.5" width="7" height="9" rx="1.5" />
      <rect x="3.5" y="15.5" width="7" height="5" rx="1.5" />
    </>
  ),
  desks: <path d="M3.5 9h17M5 9v10.5M19 9v10.5M8 5.5h8l1.5 3.5h-11zM9 13h6" />,
  approvals: <path d="M20 6 9 17l-5-5" />,
  automations: <path d="M13 3 5 13.5h6l-1 7.5 8-10.5h-6z" />,
  aiActivity: <path d="M3 12h3l2.5-6 4 13 3-9 1.5 2H21" />,
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </>
  ),
  rules: <path d="M4 6h16M4 12h10M4 18h6" />,
  plug: <path d="M9 3v6M15 3v6M6 9h12v4a6 6 0 0 1-12 0zM12 19v2" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  hash: <path d="M5 9h14M5 15h14M10 4 8 20M16 4l-2 16" />,
  help: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4M12 16.6h.01" />
    </>
  ),
  sidebar: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
      <path d="M9.5 4.5v15" />
    </>
  ),
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  close: <path d="M18 6 6 18M6 6l12 12" />,
  chevronDown: <path d="m6 9 6 6 6-6" />,
  chevronRight: <path d="m9 6 6 6-6 6" />,
  chevronUpDown: <path d="m8 9 4-4 4 4M8 15l4 4 4-4" />,
  check: <path d="M20 6 9 17l-5-5" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
    </>
  ),
  moon: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />,
  monitor: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </>
  ),
  rows: <path d="M4 6h16M4 10h16M4 14h16M4 18h16" />,
  globe: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c2.3 2.4 3.5 5.2 3.5 8.5s-1.2 6.1-3.5 8.5c-2.3-2.4-3.5-5.2-3.5-8.5S9.7 5.9 12 3.5z" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  keyboard: (
    <>
      <rect x="2.5" y="6" width="19" height="12" rx="2" />
      <path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M6 14h.01M18 14h.01M9 14h6" />
    </>
  ),
  signOut: <path d="M14 4.5h4.5a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5H14M9.5 16 5.5 12l4-4M5.5 12H15" />,
  user: (
    <>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 20c.8-3.5 3.6-5.5 7-5.5s6.2 2 7 5.5" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v2" />
    </>
  ),
  pause: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M10 9v6M14 9v6" />
    </>
  ),
  wifiOff: <path d="M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 4.2-2.5M14.8 10.5A10 10 0 0 1 19 13M2 9.5a15 15 0 0 1 4.5-2.8M11 5.6A15 15 0 0 1 22 9.5M12 20h.01" />,
  refresh: <path d="M20 11a8 8 0 0 0-14.3-4.6L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.6L20 16M20 20v-4h-4" />,
  arrowLeft: <path d="M19 12H5M12 19l-7-7 7-7" />,
  arrowRight: <path d="M5 12h14M12 5l7 7-7 7" />,
  enter: <path d="M20 5v7a3 3 0 0 1-3 3H5M9 11l-4 4 4 4" />,
  plus: <path d="M12 5v14M5 12h14" />,
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3.5 6.5 8.5 6.5 8.5-6.5" />
    </>
  ),
  chat: <path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 20 12z" />,
  sparkle: <path d="M12 3.5 14 10l6.5 2-6.5 2-2 6.5-2-6.5-6.5-2L10 10z" />,
  building: <path d="M5 20.5V5.5l7-2v17M12 8.5h7v12M3.5 20.5h17M8 8h.01M8 11.5h.01M8 15h.01M15.5 12h.01M15.5 15.5h.01" />,
  external: <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />,
  download: <path d="M12 4v12M6 10l6 6 6-6M4 20h16" />,
  copy: (
    <>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type ShellIconName = keyof typeof paths;

const DIRECTIONAL = new Set<ShellIconName>(["chevronRight", "arrowLeft", "arrowRight", "signOut", "enter", "proceeds", "forwards"]);

export function ShellIcon({ name, className, ...rest }: ShellIconProps & { name: ShellIconName }) {
  const cls = DIRECTIONAL.has(name) ? ["rtl:-scale-x-100", className].filter(Boolean).join(" ") : className;
  return (
    <I className={cls} {...rest}>
      {paths[name]}
    </I>
  );
}
