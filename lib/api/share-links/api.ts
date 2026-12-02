/**
 * The share-links data interface (SHP-21 dialog, POR-01 public page). The workspace side needs trade:read to list
 * and trade:write to create or revoke; the public side needs no account, only the token.
 */
import type { DownloadLink, ListOpts, Page, PublicShare, ShareLink, ShareLinkCreate, ShareLinkCreated, ShareLinkFilters, WriteOpts } from "./types";

export interface ShareLinksApi {
  /** GET /share-links?shipment_id= — the shipment's links, newest first (inferred: the dialog lists them). */
  list(filters: ShareLinkFilters, opts?: ListOpts): Promise<Page<ShareLink>>;
  /** POST /share-links — returns the token and URL once. */
  create(body: ShareLinkCreate, opts?: WriteOpts): Promise<ShareLinkCreated>;
  /** DELETE /share-links/{share_link_id} — revokes at once; the public page answers 410. */
  revoke(id: string): Promise<void>;
  /** GET /public/shares/{token} — no account. 404 unknown; 410 expired or revoked. */
  publicView(token: string, opts?: { signal?: AbortSignal }): Promise<PublicShare>;
  /** GET /public/shares/{token}/documents/{document_id}/download — a short-lived URL (inferred). */
  publicDownload(token: string, documentId: string): Promise<DownloadLink>;
}
