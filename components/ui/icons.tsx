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

/* ---- F0 catalogue additions (1.5–2 px stroke, 24 grid). Direction icons get `mirror` (rtl:-scale-x-100) at use. ---- */
export const IconChevronUp = (p: IconProps) => <Icon strokeWidth={2} {...p}><path d="m18 15-6-6-6 6" /></Icon>;
export const IconChevronLeft = (p: IconProps) => <Icon strokeWidth={2} {...p}><path d="m15 18-6-6 6-6" /></Icon>;
export const IconChevronsUpDown = (p: IconProps) => <Icon strokeWidth={2} {...p}><path d="m7 15 5 5 5-5M7 9l5-5 5 5" /></Icon>;
export const IconArrowRight = (p: IconProps) => <Icon strokeWidth={2} {...p}><path d="M5 12h14M12 5l7 7-7 7" /></Icon>;
export const IconArrowUp = (p: IconProps) => <Icon strokeWidth={2} {...p}><path d="M12 19V5M5 12l7-7 7 7" /></Icon>;
export const IconArrowDown = (p: IconProps) => <Icon strokeWidth={2} {...p}><path d="M12 5v14M19 12l-7 7-7-7" /></Icon>;
export const IconExternal = (p: IconProps) => <Icon {...p}><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></Icon>;
export const IconCopy = (p: IconProps) => <Icon {...p}><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a1 1 0 0 1 1-1h10" /></Icon>;
export const IconLink = (p: IconProps) => <Icon {...p}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></Icon>;
export const IconLock = (p: IconProps) => <Icon {...p}><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></Icon>;
export const IconCalendar = (p: IconProps) => <Icon {...p}><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></Icon>;
export const IconGlobe = (p: IconProps) => <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></Icon>;
export const IconPhone = (p: IconProps) => <Icon {...p}><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" /></Icon>;
export const IconTrash = (p: IconProps) => <Icon {...p}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></Icon>;
export const IconEdit = (p: IconProps) => <Icon {...p}><path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" /></Icon>;
export const IconMore = (p: IconProps) => <Icon strokeWidth={2.4} {...p}><path d="M5 12h.01M12 12h.01M19 12h.01" /></Icon>;
export const IconInfo = (p: IconProps) => <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></Icon>;
export const IconCheckCircle = (p: IconProps) => <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></Icon>;
export const IconXCircle = (p: IconProps) => <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="m9 9 6 6M15 9l-6 6" /></Icon>;
export const IconMinus = (p: IconProps) => <Icon strokeWidth={2} {...p}><path d="M5 12h14" /></Icon>;
export const IconEye = (p: IconProps) => <Icon {...p}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></Icon>;
export const IconDownload = (p: IconProps) => <Icon {...p}><path d="M12 4v12M6 10l6 6 6-6M4 20h16" /></Icon>;
export const IconZoomIn = (p: IconProps) => <Icon {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5M11 8v6M8 11h6" /></Icon>;
export const IconZoomOut = (p: IconProps) => <Icon {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5M8 11h6" /></Icon>;
export const IconPin = (p: IconProps) => <Icon {...p}><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></Icon>;
export const IconAnchor = (p: IconProps) => <Icon {...p}><circle cx="12" cy="5" r="2" /><path d="M12 7v14M5 13a7 7 0 0 0 14 0M8 11h8" /></Icon>;
export const IconUser = (p: IconProps) => <Icon {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></Icon>;
export const IconBuilding = (p: IconProps) => <Icon {...p}><path d="M4 21V5l8-2v18M12 8h8v13M8 8h.01M8 12h.01M8 16h.01M16 12h.01M16 16h.01M2 21h20" /></Icon>;
export const IconBox = (p: IconProps) => <Icon {...p}><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12 4 7.5M12 12v9" /></Icon>;
export const IconContainer = (p: IconProps) => <Icon {...p}><rect x="2" y="7" width="20" height="11" rx="1" /><path d="M6 10v5M10 10v5M14 10v5M18 10v5" /></Icon>;
export const IconTag = (p: IconProps) => <Icon {...p}><path d="M3 12V4h8l10 10-8 8zM7.5 7.5h.01" /></Icon>;
export const IconUndo = (p: IconProps) => <Icon {...p}><path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" /></Icon>;
export const IconRefresh = (p: IconProps) => <Icon {...p}><path d="M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4" /></Icon>;
export const IconSun = (p: IconProps) => <Icon {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></Icon>;
export const IconMoon = (p: IconProps) => <Icon {...p}><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" /></Icon>;
export const IconRows = (p: IconProps) => <Icon {...p}><path d="M4 6h16M4 12h16M4 18h16" /></Icon>;
export const IconHistory = (p: IconProps) => <Icon {...p}><path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2" /></Icon>;
export const IconPause = (p: IconProps) => <Icon {...p}><path d="M9 5v14M15 5v14" /></Icon>;
export const IconPlay = (p: IconProps) => <Icon {...p}><path d="M7 4v16l13-8z" /></Icon>;
export const IconFile = (p: IconProps) => <Icon {...p}><path d="M7 3h7l5 5v13H7zM14 3v5h5" /></Icon>;
export const IconImage = (p: IconProps) => <Icon {...p}><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="m21 16-5-5-9 9" /></Icon>;
export const IconOutside = (p: IconProps) => <Icon {...p}><path d="M10 5H5v14h14v-5M14 4h6v6M20 4l-8 8" /></Icon>;
export const IconShield = (p: IconProps) => <Icon {...p}><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /></Icon>;
export const IconBolt = (p: IconProps) => <Icon {...p}><path d="M13 2 4 14h7l-1 8 9-12h-7z" /></Icon>;
export const IconThumbUp = (p: IconProps) => <Icon {...p}><path d="M7 11v9H4v-9zM7 11l4-8a2 2 0 0 1 2 2v4h5.5a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.3 20H7" /></Icon>;
export const IconDrag = (p: IconProps) => <Icon strokeWidth={2.4} {...p}><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" /></Icon>;
export const IconVessel = (p: IconProps) => <Icon {...p}><path d="M2 18c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 6 0M4 15l-1-4h18l-2 4M7 11V7h7l3 4M9 7V4" /></Icon>;
export const IconKeyboard = (p: IconProps) => <Icon {...p}><rect x="2" y="6" width="20" height="12" rx="2" /><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" /></Icon>;
export const IconFlag = (p: IconProps) => <Icon {...p}><path d="M5 21V4h11l-2 4 2 4H5" /></Icon>;
export const IconDot = (p: IconProps) => <Icon {...p}><circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" /></Icon>;

// List, record and grid actions (moved from components/patterns/icons.tsx at the F0 merge).
export const IconColumns = (p: IconProps) => <Icon {...p}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M15 4v16" /></Icon>;
export const IconSort = (p: IconProps) => <Icon {...p}><path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4" /></Icon>;
export const IconGroup = (p: IconProps) => <Icon {...p}><rect x="3" y="4" width="18" height="6" rx="1.5" /><rect x="3" y="14" width="18" height="6" rx="1.5" /></Icon>;
export const IconDensity = (p: IconProps) => <Icon {...p}><path d="M4 5h16M4 10h16M4 15h16M4 20h16" /></Icon>;
export const IconArchive = (p: IconProps) => <Icon {...p}><rect x="3" y="4" width="18" height="5" rx="1" /><path d="M5 9v11h14V9M10 13h4" /></Icon>;
export const IconRestore = (p: IconProps) => <Icon {...p}><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></Icon>;
export const IconPaperclip = (p: IconProps) => <Icon {...p}><path d="m21 11-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6L15 6.6" /></Icon>;
export const IconPrint = (p: IconProps) => <Icon {...p}><path d="M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z" /></Icon>;
export const IconBookmark = (p: IconProps) => <Icon {...p}><path d="M6 3h12v18l-6-4-6 4z" /></Icon>;
export const IconEyeOff = (p: IconProps) => <Icon {...p}><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 3.9M6.6 6.6A17 17 0 0 0 2 12s4 7 10 7a10 10 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2" /></Icon>;
export const IconRail = (p: IconProps) => <Icon {...p}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M15 4v16" /></Icon>;
export const IconAt = (p: IconProps) => <Icon {...p}><circle cx="12" cy="12" r="4" /><path d="M16 12v1.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-3.5 7.1" /></Icon>;
export const IconSend = (p: IconProps) => <Icon {...p}><path d="M22 2 11 13M22 2l-7 20-4-9-9-4z" /></Icon>;
export const IconRedo = (p: IconProps) => <Icon {...p}><path d="m15 14 5-5-5-5" /><path d="M20 9H9a5 5 0 0 0 0 10h3" /></Icon>;
export const IconSpreadsheet = (p: IconProps) => <Icon {...p}><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M3 15h18M9 3v18" /></Icon>;
export const IconWrench = (p: IconProps) => <Icon {...p}><path d="M14.7 6.3a4 4 0 0 0 5 5L21 13l-8 8-3-3 8-8-1.3-1.3a4 4 0 0 1-5-5L10 2 8 4l2 2-2 2-2-2-2 2a4 4 0 0 0 5 5" /></Icon>;
