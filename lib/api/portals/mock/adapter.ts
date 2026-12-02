/** The portals mock adapter: state.ts behind the same interface as http, with latency and deep copies. */
import { run } from "@/lib/api/risk/mock-kit";
import type { PortalsApi } from "../api";
import * as s from "./state";

export const mockPortalsApi: PortalsApi = {
  listExternalUsers: (filters, opts = {}) => run(() => s.listExternalUsers(filters, opts)),
  getExternalUser: (id) => run(() => s.getExternalUser(id)),
  createExternalUser: (body, opts = {}) => run(() => s.createExternalUser(body, opts.idempotencyKey)),
  updateExternalUser: (id, body, opts) => run(() => s.updateExternalUser(id, body, opts.ifMatch)),
  archiveExternalUser: (id, opts) => run(() => s.archiveExternalUser(id, opts.ifMatch)),
  resendInvite: (id) => run(() => s.resendInvite(id)),

  listUploads: (filters, opts = {}) => run(() => s.listUploads(filters, opts)),
  reviewUpload: (id, body) => run(() => s.reviewUpload(id, body)),

  me: () => run(() => s.portalMe()),
  listShipments: (filters, opts = {}) => run(() => s.listPortalShipments(filters, opts)),
  getShipment: (id) => run(() => s.getPortalShipment(id)),
  uploadShipmentDocument: (id, body, opts = {}) => run(() => s.uploadShipmentDocument(id, body, opts.idempotencyKey)),
  recordMilestone: (id, body, opts = {}) => run(() => s.recordMilestone(id, body, opts.idempotencyKey)),
  listOrders: (opts = {}) => run(() => s.listPortalOrders(opts)),
  listInvoices: (opts = {}) => run(() => s.listPortalInvoices(opts)),
  listPurchaseOrders: (opts = {}) => run(() => s.listPortalPurchaseOrders(opts)),
  getPurchaseOrder: (id) => run(() => s.getPortalPurchaseOrder(id)),
  acknowledgePurchaseOrder: (id, body, opts) => run(() => s.acknowledgePurchaseOrder(id, body, opts.ifMatch)),
  reportCargoReady: (id, body, opts) => run(() => s.reportCargoReady(id, body, opts.ifMatch)),
  uploadPurchaseOrderDocument: (id, body, opts = {}) => run(() => s.uploadPurchaseOrderDocument(id, body, opts.idempotencyKey)),
};
