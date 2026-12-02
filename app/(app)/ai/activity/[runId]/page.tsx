import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { RunScreen } from "@/components/ai-ops/activity/run-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("ai");
  return { title: t("runs.detail") };
}

/** AI run detail: steps, tools, evidence, model calls, timings and cost. */
export default async function Page(props: PageProps<"/ai/activity/[runId]">) {
  const { runId } = await props.params;
  return <RunScreen id={decodeURIComponent(runId)} />;
}
