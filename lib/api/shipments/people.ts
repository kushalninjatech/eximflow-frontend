"use client";

/**
 * People on shipments (owners, assignees, who changed a status): the workspace members (`GET /workspace/members`).
 * In mock mode the demo people the fixtures use (lib/auth/demo) are added when the members stand-in lacks them, so
 * owners read as names, not ids.
 */
import { useMemo } from "react";
import { getApiMode } from "@/lib/api/core/config";
import { useMembers } from "@/lib/api/reference";
import { DEMO_IDENTITIES } from "@/lib/auth/demo";

export interface Person {
  id: string;
  name: string;
  role: string | null;
}

export function useShipmentPeople(): { people: Person[]; nameOf: (id: string | null | undefined) => string | null } {
  const members = useMembers();
  return useMemo(() => {
    const people: Person[] = (members.data ?? []).filter((m) => m.status !== "disabled").map((m) => ({ id: m.user_id, name: m.full_name, role: m.role }));
    if (getApiMode() !== "http") {
      for (const d of Object.values(DEMO_IDENTITIES)) if (!people.some((p) => p.id === d.userId)) people.push({ id: d.userId, name: d.name, role: d.role });
    }
    const byId = new Map(people.map((p) => [p.id, p.name]));
    return { people, nameOf: (id) => (id ? (byId.get(id) ?? null) : null) };
  }, [members.data]);
}
