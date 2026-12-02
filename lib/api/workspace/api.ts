import type { Brand, BrandImage, BrandKind, DataRequest, Tenant, TenantUpdate } from "./logic";

/** The workspace (company) and its data rights. Updates need `settings:manage`; data requests `workspace:data` (owner). */
export interface WorkspaceApi {
  get(): Promise<Tenant>;
  update(body: TenantUpdate): Promise<Tenant>;
  brand(): Promise<Brand>;
  putBrandImage(kind: BrandKind, file: Blob): Promise<BrandImage>;
  dataRequests(): Promise<DataRequest[]>;
  dataRequest(id: string): Promise<DataRequest>;
  requestExport(): Promise<DataRequest>;
  /** The open deletion request, or null when none is scheduled (the API answers 404). */
  deletionRequest(): Promise<DataRequest | null>;
  requestDeletion(confirmName: string): Promise<DataRequest>;
  cancelDeletion(): Promise<DataRequest>;
}
