import { notFound, redirect } from "next/navigation";
import { PARTY_TAB_SEGMENTS } from "@/components/parties/tabs";

// Deep links to a party tab (/parties/{id}/bank) open the record on that tab (?tab=bank).
export default async function Page(props: PageProps<"/parties/[id]/[tab]">) {
  const { id, tab } = await props.params;
  if (!(PARTY_TAB_SEGMENTS as readonly string[]).includes(tab)) notFound();
  redirect(`/parties/${encodeURIComponent(decodeURIComponent(id))}?tab=${tab}`);
}
