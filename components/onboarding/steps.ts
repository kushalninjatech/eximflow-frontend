export const STEPS = [
  { key: "company", title: "Company" },
  { key: "connect", title: "Connect", detail: "Email and WhatsApp" },
  { key: "import", title: "Import", detail: "Parties, products, shipments" },
  { key: "lanes", title: "Rule packs", detail: "Documents per lane" },
  { key: "team", title: "Team", detail: "Invite and set roles" },
] as const;

export type StepKey = (typeof STEPS)[number]["key"];

export function isStepKey(v: string | null): v is StepKey {
  return STEPS.some((s) => s.key === v);
}

/** Each step exposes `submit()`: validate + save; resolves false to stay on the step. */
export interface StepHandle {
  submit: () => Promise<boolean>;
}
