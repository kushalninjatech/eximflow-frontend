"use client";

import { useQuery } from "@tanstack/react-query";
import { opKey } from "@/lib/api/core/ops";
import { ALL } from "@/lib/api/setup/adapter";
import { mapListData, prependTo, removeFrom, replaceIn, useSetupMutation } from "@/lib/api/setup/query";
import type { InvitationQuery } from "./api";
import { membersApi } from "./index";
import type { Invitation, InvitationCreate, Member, MemberUpdate } from "./logic";

const byMembership = (m: Member) => m.membership_id;

export const memberKeys = {
  /** Members and invitations share the `/workspace` domain; these narrower prefixes avoid refetching the company. */
  members: () => opKey("list_members"),
  invitations: (query: InvitationQuery = {}) => opKey("list_invitations", { query: { limit: ALL, ...query } }),
  invitationsAll: () => ["workspace", "list_invitations"] as const,
  roles: ["roles"] as const,
};

export function useMembers() {
  return useQuery({ queryKey: memberKeys.members(), queryFn: () => membersApi().list() });
}

export function useInvitations(query: InvitationQuery = {}, options: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: memberKeys.invitations(query), queryFn: () => membersApi().invitations({ limit: ALL, ...query }), select: (p) => p.items, enabled: options.enabled });
}

/** Role / status / limit change, applied to the table at once and rolled back if refused. */
export function useUpdateMember() {
  return useSetupMutation({
    mutationFn: ({ member, patch }: { member: Member; patch: MemberUpdate }) => membersApi().update(member.membership_id, patch),
    optimistic: [
      {
        key: memberKeys.members(),
        update: (old, { member, patch }) =>
          replaceIn<Member>(
            old,
            {
              ...member,
              role: patch.role ?? member.role,
              status: patch.status ?? member.status,
              approval_limit_amount: patch.approval_limit_amount === undefined ? member.approval_limit_amount : patch.approval_limit_amount === null ? null : String(patch.approval_limit_amount),
              approval_limit_currency: patch.approval_limit_currency === undefined ? member.approval_limit_currency : patch.approval_limit_currency,
            },
            byMembership,
          ),
      },
    ],
    invalidate: () => [memberKeys.members(), memberKeys.roles, ["me"]],
  });
}

export function useRemoveMember() {
  return useSetupMutation({
    mutationFn: (member: Member) => membersApi().remove(member.membership_id),
    optimistic: [{ key: memberKeys.members(), update: (old, m) => removeFrom<Member>(old, m.membership_id, byMembership) }],
    invalidate: () => [memberKeys.members(), memberKeys.roles],
  });
}

export function useInvite() {
  return useSetupMutation({
    mutationFn: (body: InvitationCreate, { idempotencyKey }) => membersApi().invite(body, { idempotencyKey }),
    invalidate: () => [memberKeys.invitationsAll()],
    optimistic: [
      {
        key: memberKeys.invitationsAll(),
        update: (old, body) =>
          prependTo<Invitation>(old, { id: `pending-${body.email}`, email: body.email.trim().toLowerCase(), role: body.role, status: "pending", invited_by: null, created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(), accepted_at: null, revoked_at: null, delivery_error: null }),
      },
    ],
  });
}

export function useRevokeInvitation() {
  return useSetupMutation({
    mutationFn: (inv: Invitation) => membersApi().revoke(inv.id),
    optimistic: [{ key: memberKeys.invitationsAll(), update: (old, inv) => mapListData<Invitation>(old, (items) => items.map((i) => (i.id === inv.id ? { ...i, status: "revoked" } : i))) }],
    invalidate: () => [memberKeys.invitationsAll()],
  });
}
