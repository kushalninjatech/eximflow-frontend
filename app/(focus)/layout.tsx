/** Full-screen routes without the sidebar: Document review, Onboarding. Each screen sets its own background. */
export default function FocusLayout({ children }: LayoutProps<"/">) {
  return <div className="min-h-screen">{children}</div>;
}
