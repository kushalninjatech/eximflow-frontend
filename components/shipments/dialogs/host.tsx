"use client";

// The dialogs the shipment record opens (header, tabs, requirement chips). One at a time; each resets on open.
import type { ShipmentDialog } from "../record/context";
import type { ShipmentRecordCtx } from "../record/context";
import { DuplicateDialog } from "./duplicate-dialog";
import { LineDialog } from "./line-dialog";
import { MilestoneDialog } from "./milestone-dialog";
import { ShareDialog } from "./share-dialog";
import { SplitMergeDialog } from "./split-merge-dialog";
import { StatusDialog } from "./status-dialog";
import { TermsDialog } from "./terms-dialog";
import { TripDialog } from "./trip-dialog";

export function ShipmentDialogs({ ctx, dialog, onClose, onOpen }: { ctx: ShipmentRecordCtx; dialog: ShipmentDialog | null; onClose: () => void; onOpen: (d: ShipmentDialog) => void }) {
  const k = dialog?.kind;
  return (
    <>
      <StatusDialog ctx={ctx} open={k === "status"} onClose={onClose} initialTrack={dialog?.kind === "status" ? dialog.track : undefined} initialTo={dialog?.kind === "status" ? dialog.to : undefined} onMilestone={(code) => onOpen({ kind: "milestone", code })} />
      {ctx.canWrite && <TermsDialog ctx={ctx} open={k === "terms"} onClose={onClose} />}
      {ctx.canWrite && <LineDialog ctx={ctx} open={k === "line"} onClose={onClose} line={dialog?.kind === "line" ? dialog.line : undefined} />}
      {ctx.canWrite && (
        <MilestoneDialog
          ctx={ctx}
          open={k === "milestone"}
          onClose={onClose}
          code={dialog?.kind === "milestone" ? dialog.code : undefined}
          milestone={dialog?.kind === "milestone" ? dialog.milestone : undefined}
          revision={dialog?.kind === "milestone" ? dialog.revision : undefined}
        />
      )}
      {ctx.canWrite && <SplitMergeDialog ctx={ctx} open={k === "split" || k === "merge"} onClose={onClose} mode={k === "merge" ? "merge" : "split"} />}
      {ctx.canWrite && <TripDialog ctx={ctx} open={k === "trip"} onClose={onClose} trip={dialog?.kind === "trip" ? dialog.trip : undefined} />}
      <ShareDialog ctx={ctx} open={k === "share"} onClose={onClose} />
      {ctx.canWrite && <DuplicateDialog ctx={ctx} open={k === "duplicate"} onClose={onClose} />}
    </>
  );
}
