/** The share-links mock adapter: state.ts behind the same interface as http, with latency and deep copies. */
import { run } from "@/lib/api/risk/mock-kit";
import type { ShareLinksApi } from "../api";
import * as s from "./state";

export const mockShareLinksApi: ShareLinksApi = {
  list: (filters, opts = {}) => run(() => s.listShareLinks(filters, opts)),
  create: (body, opts = {}) => run(() => s.createShareLink(body, opts.idempotencyKey)),
  revoke: (id) => run(() => s.revokeShareLink(id)),
  publicView: (token) => run(() => s.publicShare(token)),
  publicDownload: (token, documentId) => run(() => s.publicDownload(token, documentId)),
};
