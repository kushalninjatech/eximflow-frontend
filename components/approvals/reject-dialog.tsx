"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlay";
import { cn } from "@/lib/cn";

const QUICK = ["Already handled", "Wrong recipient", "Details are wrong", "Not needed now"];

export function RejectDialog({
  open,
  automation,
  title,
  pending,
  onClose,
  onReject,
}: {
  open: boolean;
  automation: string;
  title: string;
  pending: boolean;
  onClose: () => void;
  onReject: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const id = useId();
  const close = () => {
    setReason("");
    onClose();
  };
  return (
    <Dialog open={open} onClose={close} title="Reject suggestion">
      <form
        className="flex flex-col gap-3.5 px-5 py-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (reason.trim()) onReject(reason.trim());
        }}
      >
        <p className="m-0 text-[13px] text-ink-3">
          <strong className="font-medium text-ink">{title}</strong> won’t be sent. Say why, so {automation} gets it right next time.
        </p>
        <div className="flex flex-wrap gap-1.5" aria-label="Common reasons" role="group">
          {QUICK.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setReason(q)}
              aria-pressed={reason === q}
              className={cn("press h-8 rounded-2xl border px-3 text-[12.5px] max-shell:h-11", reason === q ? "border-action bg-action-tint text-action" : "border-control bg-white text-ink-3 hover:bg-subtle")}
            >
              {q}
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={id} className="text-[12.5px] text-ink-3">Reason</label>
          <textarea
            id={id}
            required
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. The forwarder already confirmed by phone"
            className="resize-y rounded-control border border-control px-3 py-2 text-[13.5px] outline-none focus:border-action"
          />
        </div>
        <div className="flex justify-end gap-2 border-t border-line-soft pt-3.5">
          <Button onClick={close}>Keep suggestion</Button>
          <Button type="submit" variant="danger" disabled={!reason.trim() || pending}>
            {pending ? "Rejecting…" : "Reject suggestion"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
