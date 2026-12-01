"use client";

// DOC-05 Archive a document (every version). A message waiting to be sent that attaches it refuses the archive
// (409 has_dependents): the dialog lists it with a link to the outbox.
import { ArchiveDialog } from "@/components/patterns";
import { useToast } from "@/components/ui/toast";
import { useArchiveDocument, type DocumentRead } from "@/lib/api/documents";
import { useDocT } from "./shared";

export function ArchiveDocumentDialog({ doc, title, onClose, onDone }: { doc: Pick<DocumentRead, "id" | "version">; title: string; onClose: () => void; onDone?: () => void }) {
  const t = useDocT();
  const toast = useToast();
  const archive = useArchiveDocument();
  return (
    <ArchiveDialog
      open
      onClose={onClose}
      label={title}
      noun={t("archive.noun")}
      reasons={[t("archive.reasons.duplicate"), t("archive.reasons.wrongShipment"), t("archive.reasons.notNeeded")]}
      linked={doc.version > 1 ? [{ label: t("archive.allVersions", { count: doc.version }) }] : undefined}
      dependentHref={(d) => (d.subject_type === "message" ? "/inbox?view=outbox" : undefined)}
      onConfirm={async () => {
        await archive.mutateAsync(doc.id);
        toast(t("archive.done", { title }));
      }}
      onDone={onDone}
    />
  );
}
