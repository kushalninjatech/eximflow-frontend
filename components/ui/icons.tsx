import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Icon({ size = 16, strokeWidth = 1.8, children, ...rest }: IconProps & { children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {children}
    </svg>
  );
}

export const IconPulse = (p: IconProps) => <Icon {...p}><path d="M3 12h4l3-8 4 16 3-8h4" /></Icon>;
export const IconCheck = (p: IconProps) => <Icon {...p}><path d="M20 6 9 17l-5-5" /></Icon>;
export const IconShip = (p: IconProps) => <Icon {...p}><path d="M3 17h18l-2 4H5zM6 17V9h12v8M9 9V5h6v4" /></Icon>;
export const IconClipboard = (p: IconProps) => <Icon {...p}><path d="M8 4h8v3H8zM6 5H5v16h14V5h-1M8 12h8M8 16h5" /></Icon>;
export const IconInbox = (p: IconProps) => <Icon {...p}><path d="M4 4h16v16H4zM4 9h16" /></Icon>;
export const IconDoc = (p: IconProps) => <Icon {...p}><path d="M7 3h7l5 5v13H7zM14 3v5h5" /></Icon>;
export const IconCash = (p: IconProps) => <Icon {...p}><path d="M3 7h18v10H3zM7 12h.01M17 12h.01" /><circle cx="12" cy="12" r="2" /></Icon>;
export const IconUsers = (p: IconProps) => <Icon {...p}><circle cx="9" cy="8" r="3" /><path d="M3 20c0-3 3-5 6-5s6 2 6 5M17 11a3 3 0 0 0 0-6M21 20c0-2-1-4-3-5" /></Icon>;
export const IconRules = (p: IconProps) => <Icon {...p}><path d="M4 6h16M4 12h10M4 18h6" /></Icon>;
export const IconPlug = (p: IconProps) => <Icon {...p}><path d="M9 3v6M15 3v6M6 9h12v4a6 6 0 0 1-12 0zM12 19v2" /></Icon>;
export const IconSettings = (p: IconProps) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </Icon>
);
export const IconSpark = (p: IconProps) => <Icon {...p}><path d="M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z" /></Icon>;
export const IconSearch = (p: IconProps) => <Icon strokeWidth={2} {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></Icon>;
export const IconClose = (p: IconProps) => <Icon strokeWidth={2} {...p}><path d="M18 6 6 18M6 6l12 12" /></Icon>;
export const IconPlus = (p: IconProps) => <Icon strokeWidth={2} {...p}><path d="M12 5v14M5 12h14" /></Icon>;
export const IconChevronDown = (p: IconProps) => <Icon strokeWidth={2} {...p}><path d="m6 9 6 6 6-6" /></Icon>;
export const IconChevronRight = (p: IconProps) => <Icon strokeWidth={2} {...p}><path d="m9 6 6 6-6 6" /></Icon>;
export const IconArrowLeft = (p: IconProps) => <Icon strokeWidth={2} {...p}><path d="M19 12H5M12 19l-7-7 7-7" /></Icon>;
export const IconFilter = (p: IconProps) => <Icon {...p}><path d="M3 5h18l-7 8v6l-4 2v-8z" /></Icon>;
export const IconUpload = (p: IconProps) => <Icon {...p}><path d="M12 16V4M6 10l6-6 6 6M4 20h16" /></Icon>;
export const IconMail = (p: IconProps) => <Icon {...p}><path d="M3 5h18v14H3z" /><path d="m3 6 9 7 9-7" /></Icon>;
export const IconChat = (p: IconProps) => <Icon {...p}><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /></Icon>;
export const IconClock = (p: IconProps) => <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Icon>;
export const IconAlert = (p: IconProps) => <Icon {...p}><path d="M12 3 2 21h20zM12 10v5M12 18h.01" /></Icon>;
export const IconMenu = (p: IconProps) => <Icon strokeWidth={2} {...p}><path d="M4 6h16M4 12h16M4 18h16" /></Icon>;
