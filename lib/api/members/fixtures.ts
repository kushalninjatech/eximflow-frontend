import { DAY, fromNow } from "@/lib/api/core/mock";
import { fixtureId } from "@/lib/api/setup/mock-kit";
import type { Invitation, Member } from "./logic";

const m = (n: number, full_name: string, email: string, role: Member["role"], status: Member["status"] = "active", limit: [string, string] | null = null): Member => ({
  membership_id: fixtureId(2, n),
  user_id: fixtureId(1, n),
  full_name,
  email,
  role,
  status,
  approval_limit_amount: limit?.[0] ?? null,
  approval_limit_currency: limit?.[1] ?? null,
});

/** Meridian's team (synthetic people across offices in India, Brazil, the UAE, Vietnam and Germany). */
export function memberFixtures(): Member[] {
  return [
    m(1, "Priya Kapoor", "priya@meridian.example", "owner"),
    m(2, "Rahul Sharma", "rahul@meridian.example", "admin"),
    m(3, "Arjun Mehta", "arjun@meridian.example", "operations", "active", ["50000.00", "USD"]),
    m(4, "Sofia Almeida", "sofia.almeida@meridian.example", "sales", "active", ["25000.00", "USD"]),
    m(5, "Fatima Al-Hashimi", "fatima@meridian.example", "finance", "active", ["150000.00", "USD"]),
    m(6, "Nguyen Thi Lan", "lan.nguyen@meridian.example", "purchasing"),
    m(7, "Daniel Okafor", "daniel.okafor@auditpartners.example", "viewer"),
    m(8, "Lena Fischer", "lena.fischer@meridian.example", "sales", "disabled"),
  ];
}

const inv = (n: number, email: string, role: Invitation["role"], status: Invitation["status"], createdDaysAgo: number, extra: Partial<Invitation> = {}): Invitation => ({
  id: fixtureId(5, n),
  email,
  role,
  status,
  invited_by: fixtureId(1, 1),
  created_at: fromNow(-createdDaysAgo * DAY),
  expires_at: fromNow((7 - createdDaysAgo) * DAY),
  accepted_at: null,
  revoked_at: null,
  delivery_error: null,
  ...extra,
});

export function invitationFixtures(): Invitation[] {
  return [
    inv(1, "chen.wei@meridian.example", "operations", "sent", 2),
    inv(2, "amara.diallo@meridian.example", "finance", "failed", 1, { delivery_error: "The mailbox doesn't exist (550 5.1.1)." }),
    inv(3, "jonas.berg@meridian.example", "sales", "sent", 12),
    inv(4, "sofia.almeida@meridian.example", "sales", "accepted", 90, { accepted_at: fromNow(-89 * DAY) }),
  ];
}
