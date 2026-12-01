// QUO-03 Cost sheet — a tab of the quotation editor; this route opens it there.
import { redirect } from "next/navigation";

export default async function Page(props: PageProps<"/sales/quotations/[id]/costing">) {
  const { id } = await props.params;
  redirect(`/sales/quotations/${encodeURIComponent(id)}?tab=costing`);
}
