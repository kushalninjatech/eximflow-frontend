// SO-02 tab route: /sales/orders/[id]/documents opens the record on that tab.
import { redirect } from "next/navigation";

export default async function Page(props: PageProps<"/sales/orders/[id]/documents">) {
  const { id } = await props.params;
  redirect(`/sales/orders/${encodeURIComponent(id)}?tab=documents`);
}
