import type { Metadata } from "next";
import { PrintPreviewScreen } from "@/components/print/print-preview-screen";

export const metadata: Metadata = { title: "Print preview" };

/** PRN-01…PRN-20 print preview: /print/<kind>/<id>?lang=<document language>&paper=A4|Letter */
export default async function Page(props: PageProps<"/print/[kind]/[id]">) {
  const { kind, id } = await props.params;
  const q = await props.searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return <PrintPreviewScreen kind={kind} id={id} lang={one(q.lang)} paper={one(q.paper)} />;
}
