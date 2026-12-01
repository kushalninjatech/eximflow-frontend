"use client";

import { useImperativeHandle, useRef, useState, type Ref } from "react";
import { ApiError, errorMessage } from "@/lib/api/core";
import { ROLES, roleInfo, useInviteUser, type RoleKey } from "@/lib/api/settings";
import { inviteSchema } from "@/lib/api/settings/validation";
import { Button } from "@/components/ui/button";
import { IconClose, IconPlus } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import { Select } from "@/components/ui/combobox";
import { inputClass } from "@/components/settings/form";
import { cn } from "@/lib/cn";
import { StepHeading } from "./step-heading";
import type { StepHandle } from "./steps";

const ROLE_OPTIONS = ROLES.filter((x) => x.key !== "owner").map((x) => ({ value: x.key, label: x.label }));

interface InviteRow {
  id: number;
  email: string;
  role: RoleKey;
  error?: string;
  sent?: boolean;
}

export function TeamStep({ ref }: { ref?: Ref<StepHandle> }) {
  const [rows, setRows] = useState<InviteRow[]>([
    { id: 1, email: "", role: "ops" },
    { id: 2, email: "", role: "docs" },
    { id: 3, email: "", role: "finance" },
  ]);
  const nextId = useRef(4);
  const invite = useInviteUser();
  const toast = useToast();

  const update = (id: number, patch: Partial<InviteRow>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  useImperativeHandle(ref, () => ({
    submit: async () => {
      const todo = rows.filter((r) => r.email.trim() && !r.sent);
      // Validate everything first so the person sees every problem at once.
      const seen = new Set<string>();
      const checked = rows.map((r) => {
        if (!r.email.trim() || r.sent) return { ...r, error: undefined };
        const res = inviteSchema.safeParse({ email: r.email, role: r.role });
        if (!res.success) return { ...r, error: res.error.issues[0].message };
        if (seen.has(res.data.email)) return { ...r, error: "This email is already in the list" };
        seen.add(res.data.email);
        return { ...r, error: undefined };
      });
      setRows(checked);
      if (checked.some((r) => r.error)) return false;

      let sent = 0;
      let failed = false;
      for (const r of todo) {
        try {
          await invite.mutateAsync({ email: r.email.trim(), role: r.role });
          sent++;
          update(r.id, { sent: true, error: undefined });
        } catch (e) {
          failed = true;
          update(r.id, { error: e instanceof ApiError ? errorMessage(e) : "Couldn’t send this invite" });
        }
      }
      if (failed) return false;
      toast(sent > 0 ? `Workspace ready · ${sent} ${sent === 1 ? "invite" : "invites"} sent` : "Workspace ready");
      return true;
    },
  }));

  return (
    <section className="flex animate-up flex-col gap-[18px]">
      <StepHeading title="Invite your team">Roles decide who can approve AI drafts.</StepHeading>
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {rows.map((r, i) => {
          const emailId = `invite-email-${r.id}`;
          const roleId = `invite-role-${r.id}`;
          return (
            <li key={r.id} className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <label htmlFor={emailId} className="sr-only">
                  Teammate {i + 1} email
                </label>
                <input
                  id={emailId}
                  type="email"
                  autoComplete="off"
                  placeholder="name@company.example"
                  value={r.email}
                  disabled={r.sent}
                  aria-invalid={r.error ? true : undefined}
                  aria-describedby={r.error ? `${emailId}-err` : undefined}
                  onChange={(e) => update(r.id, { email: e.target.value, error: undefined })}
                  className={cn(inputClass, "flex-[1_1_260px]")}
                />
                <label htmlFor={roleId} className="sr-only">
                  Teammate {i + 1} role
                </label>
                <fieldset disabled={r.sent} title={roleInfo(r.role).can} className="m-0 min-w-0 flex-[1_1_180px] border-0 p-0 md:flex-[0_1_200px]">
                  <Select
                    id={roleId}
                    value={r.role}
                    onChange={(v) => update(r.id, { role: v as RoleKey })}
                    options={ROLE_OPTIONS}
                    className="disabled:cursor-not-allowed disabled:bg-subtle disabled:text-ink-4"
                  />
                </fieldset>
                {r.sent ? (
                  <span className="text-[12.5px] font-medium text-ok-ink">Invite sent</span>
                ) : (
                  <button
                    type="button"
                    aria-label={`Remove teammate ${i + 1}`}
                    onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}
                    className="flex size-11 items-center justify-center rounded-control text-ink-4 hover:bg-canvas md:size-9"
                  >
                    <IconClose size={14} />
                  </button>
                )}
              </div>
              {r.error && (
                <span id={`${emailId}-err`} className="text-[12.5px] text-block-ink">
                  {r.error}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <Button variant="dashed" className="self-start max-md:h-11" onClick={() => setRows((rs) => [...rs, { id: nextId.current++, email: "", role: "viewer" }])}>
        <IconPlus size={13} /> Add another
      </Button>
      <p className="m-0 text-[12.5px] text-ink-4">Leave a row empty to skip it. You can invite more people later in Settings.</p>
    </section>
  );
}
