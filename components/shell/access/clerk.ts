import dynamic from "next/dynamic";

/** Clerk is on when its publishable key is configured. */
export const clerkEnabled = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

/** Loaded on demand so demo and test builds never ship Clerk's UI. */
export const ClerkWidget = dynamic(() => import("./clerk-widgets"), { ssr: false });
