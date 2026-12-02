import { redirect } from "next/navigation";

/** Dashboards live at /dashboards (the Insights nav item); this keeps /reports/dashboards from dead-ending. */
export default function Page() {
  redirect("/dashboards");
}
