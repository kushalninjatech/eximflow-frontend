/** Demo subject names and cookies, dependency-free (used by proxy.ts at the edge). */
export const DEMO_SUBJECTS = ["demo_owner", "demo_admin", "demo_ops", "demo_ops2", "demo_sales", "demo_purchasing", "demo_finance", "demo_viewer"] as const;
export type DemoSubject = (typeof DEMO_SUBJECTS)[number];

export const DEMO_SUBJECT_COOKIE = "ef_demo_subject";
export const DEMO_ORG_COOKIE = "ef_demo_org";

export function isDemoSubject(v: unknown): v is DemoSubject {
  return typeof v === "string" && (DEMO_SUBJECTS as readonly string[]).includes(v);
}
