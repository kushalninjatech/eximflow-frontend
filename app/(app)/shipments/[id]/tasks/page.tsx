import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { TasksTab } from "@/components/shipments/tabs/tasks-tab";
import { normaliseRef } from "../ref";

export async function generateMetadata(props: PageProps<"/shipments/[id]/tasks">): Promise<Metadata> {
  const { id } = await props.params;
  const t = await getT("shipments");
  return { title: `${normaliseRef(id)} · ${t("record.tabs.tasks")}` };
}

export default function Page() {
  return <TasksTab />;
}
