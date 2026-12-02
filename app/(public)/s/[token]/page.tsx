// POR-01 Shared link view
import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { PublicShareScreen } from "@/components/portals/public-share-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("portals");
  // The token is the credential: never indexed, never sent as a referrer.
  return { title: t("share.public.title"), robots: { index: false, follow: false }, referrer: "no-referrer" };
}

export default async function Page(props: PageProps<"/s/[token]">) {
  const { token } = await props.params;
  return <PublicShareScreen token={token} />;
}
