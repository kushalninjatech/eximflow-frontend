// ACC-03
import type { Metadata } from "next";
import { InviteScreen } from "@/components/shell/access/invite-screen";
import { getShellT } from "@/components/shell/i18n-server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getShellT();
  return { title: t("access.meta.invite") };
}

export default async function Page(props: PageProps<"/invite/[token]">) {
  const { token } = await props.params;
  return <InviteScreen token={token} />;
}
