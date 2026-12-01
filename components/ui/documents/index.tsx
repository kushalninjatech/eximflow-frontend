"use client";

/** Document surfaces. The PDF viewer (pdf.js) loads lazily; the rest are light. */
import dynamic from "next/dynamic";
import { Skeleton } from "../primitives";
export { DocumentPaper, type DocumentPaperProps, type PaperLine, type PaperParty } from "./document-paper";
export { FieldList, type ExtractedField, type FieldListProps } from "./field-list";
export { Uploader, detectDocKind, mockUpload, DOC_KINDS, type DocKind, type UploadFn, type UploadItem, type UploaderProps } from "./uploader";
export type { EvidenceBox, PdfViewerProps } from "./pdf-viewer";

export const PdfViewer = dynamic(() => import("./pdf-viewer").then((m) => m.PdfViewer), {
  ssr: false,
  loading: () => <Skeleton className="h-full min-h-[420px] w-full" rounded="card" />,
});
