"use client";

import { useState, type FormEvent } from "react";
import { ApiError, errorMessage } from "@/lib/api/core";
import { ROLES, roleInfo, useInviteUser, useMe, useUpdateUserRole, useUsers, type RoleKey, type TeamUser } from "@/lib/api/settings";
import { fieldErrors, inviteSchema } from "@/lib/api/settings/validation";
import { cn } from "@/lib/cn";
import { SearchField } from "@/components/search/find";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlay";
import { EmptyState, ErrorState, Pill, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { Field, SectionHead, Select, TextInput } from "./form";

const AVATAR_BG: Record<RoleKey, string> = {
  owner: "bg-action-tint",
  admin: "bg-action-tint",
  ops: "bg-warn-tint",
  docs: "bg-ok-tint",
  finance: "bg-canvas",
  viewer: "bg-[#e3f8fb]",
};

/** ⌘F search over the team: name, email and role. */
export function matchesTeamUser(u: TeamUser, query: string): boolean {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const role = roleInfo(u.role);
  const text = [u.name, u.email, role.label, u.status === "invited" ? "invite sent invited" : ""].join(" ").toLowerCase();
  return words.every((w) => text.includes(w));
}

export function TeamTab() {
  const users = useUsers();
  const me = useMe();
  const [inviting, setInviting] = useState(false);
  const [query, setQuery] = useState("");
  const canManage = me.data?.role === "owner" || me.data?.role === "admin";
  const all = users.data?.items ?? [];
  const shown = all.filter((u) => matchesTeamUser(u, query));

  return (
    <section className="flex flex-col gap-3.5">
      <SectionHead
        title="Team & roles"
        description="Roles decide what each person can approve. AI never gets more access than the person it works for."
        actions={
          canManage && (
            <Button variant="primary" size="lg" className="max-md:h-11" onClick={() => setInviting(true)}>
              Invite teammate
            </Button>
          )
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <span className="text-[12.5px] text-ink-4">
          {users.data ? (query.trim() ? `${shown.length} of ${all.length} people` : `${all.length} ${all.length === 1 ? "person" : "people"}`) : "\u00a0"}
        </span>
        <SearchField value={query} onChange={setQuery} placeholder="Search name, email or role" label="Search team" className="w-full md:w-[280px]" />
      </div>
      <div className="overflow-hidden rounded-card border border-hairline">
        {users.isError ? (
          <ErrorState error={users.error} onRetry={() => users.refetch()} />
        ) : users.isLoading ? (
          Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="flex items-center gap-4 border-t border-canvas px-4 py-3 first:border-t-0">
              <Skeleton className="size-8 rounded-full" />
              <Skeleton className="h-4 flex-1" />
            </div>
          ))
        ) : shown.length ? (
          <ul className="m-0 list-none p-0">
            {shown.map((u) => (
              <TeamRow key={u.id} user={u} isMe={u.id === me.data?.id} canManage={canManage} />
            ))}
          </ul>
        ) : query.trim() && all.length ? (
          <EmptyState title={`No one matches “${query.trim()}”`}>Search looks at names, email addresses and roles.</EmptyState>
        ) : (
          <EmptyState title="No one here yet">Invite your team so they can approve AI drafts.</EmptyState>
        )}
      </div>
      <InviteDialog open={inviting} onClose={() => setInviting(false)} />
    </section>
  );
}

function TeamRow({ user, isMe, canManage }: { user: TeamUser; isMe: boolean; canManage: boolean }) {
  const toast = useToast();
  const update = useUpdateUserRole();
  const role = roleInfo(user.role);
  const selectId = `role-${user.id}`;

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-t border-canvas px-4 py-3 transition-colors first:border-t-0 hover:bg-subtle">
      <span aria-hidden="true" className={cn("flex size-8 shrink-0 items-center justify-center rounded-full text-[11.5px] font-semibold text-ink-2", AVATAR_BG[user.role])}>
        {user.initials}
      </span>
      <span className="min-w-0 flex-[1_1_200px]">
        <span className="flex flex-wrap items-center gap-2 font-medium">
          {user.name}
          {isMe && <span className="text-[12px] font-normal text-ink-4">(you)</span>}
          {user.status === "invited" && <Pill tone="warn">Invite sent</Pill>}
        </span>
        <span className="block truncate text-[12.5px] text-ink-4">{user.email}</span>
      </span>
      <span className="flex-[1_1_220px] text-[12.5px] text-ink-3">{role.can}</span>
      {canManage && !isMe ? (
        <span className="flex items-center">
          <label htmlFor={selectId} className="sr-only">
            Role for {user.name}
          </label>
          <select
            id={selectId}
            value={user.role}
            disabled={update.isPending}
            onChange={(e) => {
              const next = e.target.value as RoleKey;
              update.mutate(
                { id: user.id, role: next },
                {
                  onSuccess: () => toast(`${user.name} is now ${roleInfo(next).label}`),
                  onError: (err) => toast(errorMessage(err), { tone: "block" }),
                },
              );
            }}
            className="h-11 rounded-[12px] border border-control bg-canvas px-2.5 text-[12px] font-semibold text-ink-2 md:h-[26px]"
          >
            {ROLES.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </select>
        </span>
      ) : (
        <span className="rounded-[12px] bg-canvas px-2.5 py-[3px] text-[12px] font-semibold text-ink-2">{role.label}</span>
      )}
    </li>
  );
}

function InviteDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const invite = useInviteUser();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<RoleKey>("ops");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const close = () => {
    setEmail("");
    setName("");
    setRole("ops");
    setErrors({});
    invite.reset();
    onClose();
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = inviteSchema.safeParse({ email, name: name || undefined, role });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    invite.mutate(parsed.data, {
      onSuccess: (u) => {
        toast(`Invite sent to ${u.email}`);
        close();
      },
      onError: (err) => {
        if (err instanceof ApiError && err.status === 409) setErrors({ email: errorMessage(err) });
        else toast(errorMessage(err), { tone: "block" });
      },
    });
  };

  return (
    <Dialog open={open} onClose={close} title="Invite teammate">
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4 p-5">
        <Field label="Work email" error={errors.email}>
          {(a) => <TextInput {...a} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.example" autoFocus />}
        </Field>
        <Field label="Name (optional)" error={errors.name}>
          {(a) => <TextInput {...a} value={name} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Field label="Role" hint={roleInfo(role).can} error={errors.role}>
          {(a) => (
            <Select {...a} value={role} onChange={(e) => setRole(e.target.value as RoleKey)}>
              {ROLES.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="secondary" size="lg" className="max-md:h-11" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="lg" className="max-md:h-11" disabled={invite.isPending}>
            {invite.isPending ? "Sending…" : "Send invite"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
