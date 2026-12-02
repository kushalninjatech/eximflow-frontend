import { redirect } from "next/navigation";

// LC-03 tab route: the record page holds the tabs; this path opens it on the "scrutiny" tab.
export default async function Page(props: PageProps<"/letters-of-credit/[id]/scrutiny">) {
  const { id } = await props.params;
  redirect(`/letters-of-credit/${encodeURIComponent(id)}?tab=scrutiny`);
}
