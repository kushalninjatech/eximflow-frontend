/** Share links (P1) and portals (P2): no app shell, no workspace navigation. Pages bring their own header. */
export default function PublicLayout({ children }: LayoutProps<"/">) {
  return <div className="min-h-dvh bg-canvas">{children}</div>;
}
