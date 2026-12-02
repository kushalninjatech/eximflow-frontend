/**
 * The share-links http adapter. API_PLAN §7 plans `POST /share-links`, `DELETE /share-links/{id}` and
 * `GET /public/shares/{token}`; none is in openapi.json yet. The list and the download link are inferred.
 */
import type { Query } from "@/lib/api/core/config";
import { request } from "@/lib/api/core/http";
import type { ShareLinksApi } from "./api";

const enc = encodeURIComponent;

export const httpShareLinksApi: ShareLinksApi = {
  // MOCK: GET /share-links not in openapi.json (inferred)
  list: (filters, opts = {}) => request(`/share-links`, { query: { ...(filters as Query), cursor: opts.cursor ?? undefined, limit: opts.limit }, signal: opts.signal }),
  // MOCK: POST /share-links not in openapi.json
  create: (body, opts = {}) => request(`/share-links`, { method: "POST", body, idempotencyKey: opts.idempotencyKey }),
  // MOCK: DELETE /share-links/{share_link_id} not in openapi.json
  revoke: async (id) => {
    await request(`/share-links/${enc(id)}`, { method: "DELETE" });
  },
  // MOCK: GET /public/shares/{token} not in openapi.json
  publicView: (token, opts = {}) => request(`/public/shares/${enc(token)}`, { signal: opts.signal }),
  // MOCK: GET /public/shares/{token}/documents/{document_id}/download not in openapi.json (inferred)
  publicDownload: (token, documentId) => request(`/public/shares/${enc(token)}/documents/${enc(documentId)}/download`),
};
