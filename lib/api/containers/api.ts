/**
 * Containers and cargo allocation (SHP-03e, SHP-09, SHP-10). One method per backend operation. Writes check the
 * shipment's version (`ifMatch` = the shipment's ETag) and return its new ETag.
 */
import { callOp } from "@/lib/api/core/ops";
import { extra, withEtag, type Versioned, type WriteOpts } from "@/lib/api/shipment-ops/adapter";
import type { Container, ContainerContentCreate, ContainerContentUpdate, ContainerCreateInput, ContainerUpdate } from "./types";

export interface ContainersApi {
  /** list_containers: GET /shipments/{shipment_id}/containers (live ones, with contents and current VGM). */
  list(shipmentId: string, signal?: AbortSignal): Promise<Container[]>;
  /** add_container: POST /shipments/{shipment_id}/containers (number checked against ISO 6346). */
  create(shipmentId: string, body: ContainerCreateInput, opts?: WriteOpts): Promise<Versioned<Container>>;
  /** update_container: PATCH …/containers/{container_id}. */
  update(shipmentId: string, containerId: string, body: ContainerUpdate, opts?: WriteOpts): Promise<Versioned<Container>>;
  /** archive_container: DELETE …/containers/{container_id} — 409 has_dependents while it holds cargo. */
  archive(shipmentId: string, containerId: string, opts?: WriteOpts): Promise<Versioned<null>>;
  /** add_container_content: POST …/containers/{container_id}/contents — 409 over_allocated past the line. */
  addContent(shipmentId: string, containerId: string, body: ContainerContentCreate, opts?: WriteOpts): Promise<Versioned<Container>>;
  /** update_container_content: PATCH …/contents/{content_id} — change counts/weights or move to another container. */
  updateContent(shipmentId: string, containerId: string, contentId: string, body: ContainerContentUpdate, opts?: WriteOpts): Promise<Versioned<Container>>;
  /** remove_container_content: DELETE …/contents/{content_id}. */
  removeContent(shipmentId: string, containerId: string, contentId: string, opts?: WriteOpts): Promise<Versioned<null>>;
}

export const httpContainersApi: ContainersApi = {
  list: (shipment_id, signal) => callOp("list_containers", { path: { shipment_id }, signal }),
  create: (shipment_id, body, opts) => withEtag("add_container", { path: { shipment_id }, body: { is_reefer: false, ...body }, ...extra(opts) }),
  update: (shipment_id, container_id, body, opts) => withEtag("update_container", { path: { shipment_id, container_id }, body, ...extra(opts) }),
  archive: async (shipment_id, container_id, opts) => {
    const r = await withEtag("archive_container", { path: { shipment_id, container_id }, ...extra(opts) });
    return { data: null, etag: r.etag };
  },
  addContent: (shipment_id, container_id, body, opts) => withEtag("add_container_content", { path: { shipment_id, container_id }, body, ...extra(opts) }),
  updateContent: (shipment_id, container_id, content_id, body, opts) => withEtag("update_container_content", { path: { shipment_id, container_id, content_id }, body, ...extra(opts) }),
  removeContent: async (shipment_id, container_id, content_id, opts) => {
    const r = await withEtag("remove_container_content", { path: { shipment_id, container_id, content_id }, ...extra(opts) });
    return { data: null, etag: r.etag };
  },
};
