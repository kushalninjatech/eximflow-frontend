"use client";

/**
 * Clerk's hosted sign-in / sign-up, themed to our tokens. Loaded only when NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is set
 * (see access/clerk.ts); until the Clerk app exists, the demo sign-in covers development (plan §13).
 */
import { ClerkProvider, SignIn, SignUp } from "@clerk/nextjs";

const appearance = {
  variables: {
    colorPrimary: "var(--color-action)",
    colorText: "var(--color-ink)",
    colorTextSecondary: "var(--color-ink-3)",
    colorBackground: "var(--color-panel)",
    colorInputBackground: "var(--color-panel)",
    colorInputText: "var(--color-ink)",
    borderRadius: "8px",
    fontFamily: "var(--font-sans)",
  },
  elements: { card: { boxShadow: "none", border: "0" }, rootBox: { width: "100%" } },
};

export default function ClerkWidget({ kind, redirectUrl }: { kind: "sign-in" | "sign-up"; redirectUrl: string }) {
  return (
    <ClerkProvider publishableKey={process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY} appearance={appearance}>
      {kind === "sign-in" ? (
        <SignIn routing="hash" signUpUrl="/sign-up" forceRedirectUrl={redirectUrl} />
      ) : (
        <SignUp routing="hash" signInUrl="/sign-in" forceRedirectUrl={redirectUrl} />
      )}
    </ClerkProvider>
  );
}
