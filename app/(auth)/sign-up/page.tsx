// ACC-02
import type { Metadata } from "next";
import { Suspense } from "react";
import { SignUpScreen } from "@/components/shell/access/sign-up-screen";
import { getShellT } from "@/components/shell/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getShellT();
  return { title: t("access.meta.signUp") };
}

export default function Page() {
  return (
    <Suspense>
      <SignUpScreen />
    </Suspense>
  );
}
