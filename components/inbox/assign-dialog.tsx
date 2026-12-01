"use client";

// Assign a conversation to a teammate (INB-01 `A`, INB-02 more menu). Only people who can read trade records.
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { useErrorText } from "@/lib/i18n/errors";
import { ConflictError } from "@/lib/api/core";
import { Button, Dialog, DialogFooter, Select, useToast } from "@/components/ui";
import type { ThreadSummary } from "@/lib/api/inbox";
import { useUpdateThread } from "@/lib/api/inbox/hooks";
import { useMeId, useWorkspacePeople } from "@/lib/api/operations/hooks";

export function AssignDialog({ thread, onClose }: { thread: ThreadSummary; onClose: () => void }) {
  const t = useT("inbox");
  const toast = useToast();
  const errorText = useErrorText();
  const people = useWorkspacePeople();
  const meId = useMeId();
  const update = useUpdateThread();
  const [who, setWho] = useState(thread.assigned_to ?? "");
  const submit = (id: string) =>
    update.mutate(
      { id: thread.id, version: thread.version ?? 1, patch: { assigned_to: id || null } },
      {
        onSuccess: () => {
          toast(id ? t("assign.done", { name: people.data?.find((p) => p.id === id)?.name ?? "" }) : t("assign.cleared"), { tone: "ok" });
          onClose();
        },
        onError: (e) => toast(e instanceof ConflictError ? t("errors.conflict") : errorText(e), { tone: "block" }),
      },
    );
  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title={t("assign.title")}
      description={thread.subject ?? undefined}
      footer={
        <DialogFooter>
          {meId && meId !== thread.assigned_to && (
            <Button variant="ghost" onClick={() => submit(meId)}>
              {t("assign.toMe")}
            </Button>
          )}
          <Button variant="primary" onClick={() => submit(who)} loading={update.isPending} disabled={who === (thread.assigned_to ?? "")}>
            {who ? t("assign.submit") : t("assign.clear")}
          </Button>
        </DialogFooter>
      }
    >
      <div className="px-5 py-4">
        <Select label={t("assign.person")} value={who} onChange={setWho} options={[{ value: "", label: t("assign.nobody") }, ...(people.data ?? []).filter((p) => p.canTrade).map((p) => ({ value: p.id, label: p.name, hint: p.email }))]} />
      </div>
    </Dialog>
  );
}
