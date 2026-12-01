/**
 * The component catalogue (plan §3.6), one import path: `import { Button, MoneyInput, Drawer } from "@/components/ui"`.
 * Heavy pieces stay lazy: charts (`@/components/ui/chart`), the map (`@/components/ui/map`) and the PDF viewer
 * (`@/components/ui/documents`) are separate entry points. AI primitives live in `@/components/ai`.
 * Server components that only need display primitives import `@/components/ui/primitives` (no client code).
 */
export * from "./button";
export * from "./kbd";
export * from "./field";
export * from "./text-input";
export * from "./money-input";
export * from "./date-input";
export * from "./phone-input";
export * from "./combobox";
export * from "./choice";
export * from "./file-drop";
export * from "./code-picker";
export * from "./pickers";
export * from "./display";
export * from "./overlay";
export * from "./toast";
export { Card, StatusLabel, Dot, Pill, Badge, Tag, Avatar, AvatarGroup, initialsOf, RouteBar, DocPips, Segmented, Skeleton, SkeletonText, LineDrawing, EmptyState, ErrorState, Ring, type EmptyDrawing } from "./primitives";
export * from "./icons";
export { useUiT, tUi, type UiT } from "./i18n";
export * as decimal from "./lib/decimal";
export { formatAmount, formatMoneyText, minorUnits, currencySymbol, convertQuantity, unitLabel, unitInfo } from "./lib/money";
