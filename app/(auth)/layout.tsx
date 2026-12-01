/** Access screens (sign in, sign up, invitation, reset): no shell, no session required. */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return <>{children}</>;
}
