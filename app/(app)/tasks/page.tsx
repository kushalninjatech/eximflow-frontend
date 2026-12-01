// TSK-01 My tasks · TSK-02 Task drawer (?task=) · TSK-04 Apply playbook (?apply=playbook&shipment=)
import type { Metadata } from "next";
import { Suspense } from "react";
import { getT } from "@/lib/i18n/server";
import { TasksScreen } from "@/components/tasks/tasks-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("tasks");
  return { title: t("title") };
}

export default function Page() {
  return (
    <Suspense>
      <TasksScreen />
    </Suspense>
  );
}
