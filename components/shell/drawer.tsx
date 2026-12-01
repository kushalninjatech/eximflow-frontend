"use client";

/**
 * Shell drawers (notifications, shortcuts, support, More, workspaces) on the F0 ui Drawer: side panel from the
 * inline end, a full-screen sheet on phones, focus trapped, Esc and the scrim close it.
 */
import type { ReactNode } from "react";
import { Drawer as UiDrawer } from "@/components/ui/overlay";

export function Drawer({
  open,
  onClose,
  title,
  headerExtra,
  children,
  footer,
  width = 420,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Buttons in the header, before Close. */
  headerExtra?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}) {
  return (
    <UiDrawer open={open} onClose={onClose} title={title} actions={headerExtra} footer={footer} width={width}>
      {children}
    </UiDrawer>
  );
}
