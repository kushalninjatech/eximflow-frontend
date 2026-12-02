import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DESK_KEYS, type DeskKey } from "@/lib/api/autonomy/catalogue";
import { getT } from "@/lib/i18n/server";
import { DeskScreen } from "@/components/ai-ops/desks/desk-screen";

const isDesk = (d: string): d is DeskKey => (DESK_KEYS as readonly string[]).includes(d);

export async function generateMetadata(props: PageProps<"/ai/desks/[desk]">): Promise<Metadata> {
  const { desk } = await props.params;
  const t = await getT("ai");
  return { title: isDesk(desk) ? t(`deskNames.${desk}`) : t("desks.title") };
}

/** A desk's page: working on, waiting for you, recent turns, autonomy, accuracy (plan §6.5). */
export default async function Page(props: PageProps<"/ai/desks/[desk]">) {
  const { desk } = await props.params;
  if (!isDesk(desk)) notFound();
  return <DeskScreen desk={desk} />;
}
