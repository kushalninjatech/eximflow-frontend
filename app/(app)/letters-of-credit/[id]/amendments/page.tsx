import { redirect } from "next/navigation";

// LC-03 tab route: the record page holds the tabs; this path opens it on the "amendments" tab.
export default async function Page(props: PageProps<"/letters-of-credit/[id]/amendments">) {
  const { id } = await props.params;
  redirect(`/letters-of-credit/${encodeURIComponent(id)}?tab=amendments`);
}
