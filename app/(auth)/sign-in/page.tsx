// ACC-01
import type { Metadata } from "next";
import { Suspense } from "react";
import { SignInScreen } from "@/components/shell/access/sign-in-screen";
import { getShellT } from "@/components/shell/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getShellT();
  return { title: t("access.meta.signIn") };
}

export default function Page() {
  return (
    <Suspense>
      <SignInScreen />
    </Suspense>
  );
}
