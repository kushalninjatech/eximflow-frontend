/**
 * The portals data interface. Two audiences:
 * - the workspace (members:manage) manages outside accounts; documents:write reviews what they upload;
 * - the outside person (CHA, forwarder, buyer, supplier) uses `/portal/*`, scoped by the server to the records
 *   shared with them: anything else answers 404, never 403, so it doesn't reveal that it exists.
 */
import type {
  AcknowledgeInput,
  CargoReadyInput,
  ExternalUser,
  ExternalUserCreate,
  ExternalUserFilters,
  ExternalUserUpdate,
  ListOpts,
  MilestoneInput,
  Page,
  PortalInvoice,
  PortalMilestone,
  PortalOrder,
  PortalPurchaseOrder,
  PortalSession,
  PortalShipment,
  PortalShipmentDetail,
  PortalShipmentFilters,
  PortalUpload,
  PortalUploadInput,
  UploadReviewFilters,
  UploadReviewInput,
  WriteOpts,
} from "./types";

export interface PortalsApi {
  /* workspace: outside accounts */
  listExternalUsers(filters: ExternalUserFilters, opts?: ListOpts): Promise<Page<ExternalUser>>;
  getExternalUser(id: string, opts?: { signal?: AbortSignal }): Promise<ExternalUser>;
  /** Sends the invitation (the person's click is the approval). */
  createExternalUser(body: ExternalUserCreate, opts?: WriteOpts): Promise<ExternalUser>;
  updateExternalUser(id: string, body: ExternalUserUpdate, opts: WriteOpts): Promise<ExternalUser>;
  /** Revokes access; 409 has_dependents while their uploads wait for review. */
  archiveExternalUser(id: string, opts: WriteOpts): Promise<void>;
  resendInvite(id: string): Promise<ExternalUser>;

  /* workspace: review uploads (POR-03 lands them as "received, pending review") */
  listUploads(filters: UploadReviewFilters, opts?: ListOpts): Promise<Page<PortalUpload>>;
  reviewUpload(id: string, body: UploadReviewInput): Promise<PortalUpload>;

  /* the outside person */
  me(opts?: { signal?: AbortSignal }): Promise<PortalSession>;
  /** POR-02 / POR-05: shipments shared with them. */
  listShipments(filters: PortalShipmentFilters, opts?: ListOpts): Promise<Page<PortalShipment>>;
  getShipment(id: string, opts?: { signal?: AbortSignal }): Promise<PortalShipmentDetail>;
  /** POR-03. */
  uploadShipmentDocument(id: string, body: PortalUploadInput, opts?: WriteOpts): Promise<PortalUpload>;
  /** POR-04. */
  recordMilestone(id: string, body: MilestoneInput, opts?: WriteOpts): Promise<PortalMilestone[]>;
  /** POR-05 (buyer). */
  listOrders(opts?: ListOpts): Promise<Page<PortalOrder>>;
  listInvoices(opts?: ListOpts): Promise<Page<PortalInvoice>>;
  /** POR-06 (supplier). */
  listPurchaseOrders(opts?: ListOpts): Promise<Page<PortalPurchaseOrder>>;
  getPurchaseOrder(id: string, opts?: { signal?: AbortSignal }): Promise<PortalPurchaseOrder>;
  acknowledgePurchaseOrder(id: string, body: AcknowledgeInput, opts: WriteOpts): Promise<PortalPurchaseOrder>;
  reportCargoReady(id: string, body: CargoReadyInput, opts: WriteOpts): Promise<PortalPurchaseOrder>;
  uploadPurchaseOrderDocument(id: string, body: PortalUploadInput, opts?: WriteOpts): Promise<PortalUpload>;
}
