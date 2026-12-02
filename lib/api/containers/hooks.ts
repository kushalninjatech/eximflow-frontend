"use client";

/**
 * Containers and allocation hooks (SHP-03e, SHP-09, SHP-10). Writes take the shipment's ETag as `ifMatch` and
 * apply optimistically (an over-allocation or a conflict rolls the cache back; the screen shows the error).
 */
import { useQuery } from "@tanstack/react-query";
import { opKey } from "@/lib/api/core/ops";
import type { WriteOpts } from "@/lib/api/shipment-ops/adapter";
import { patchById, useOpsMutation } from "@/lib/api/shipment-ops/hooks";
import { containersApi } from "./adapter";
import { packingListKey } from "@/lib/api/packing-lists/keys";
import type { Container, ContainerContentCreate, ContainerContentUpdate, ContainerCreateInput as ContainerCreate, ContainerUpdate } from "./types";

export const containersKey = (shipmentId: string) => opKey("list_containers", { path: { shipment_id: shipmentId } });

export function useContainers(shipmentId: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: containersKey(shipmentId),
    queryFn: ({ signal }) => containersApi.list(shipmentId, signal),
    enabled: options.enabled ?? !!shipmentId,
  });
}

type W<T> = T & { opts?: WriteOpts };
const defined = <T extends object>(v: T) => Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined)) as Partial<T>;

export function useCreateContainer(shipmentId: string) {
  return useOpsMutation<W<{ body: ContainerCreate }>, Container>({
    shipmentId,
    create: true,
    mutationFn: ({ body, opts }, { idempotencyKey }) => containersApi.create(shipmentId, body, { ...opts, idempotencyKey }),
  });
}

export function useUpdateContainer(shipmentId: string) {
  return useOpsMutation<W<{ containerId: string; body: ContainerUpdate }>, Container>({
    shipmentId,
    mutationFn: ({ containerId, body, opts }) => containersApi.update(shipmentId, containerId, body, opts),
    optimistic: { key: () => containersKey(shipmentId), apply: (old, { containerId, body }) => patchById<Container>(old, containerId, (c) => ({ ...c, ...defined(body) }) as Container) },
    invalidate: () => [packingListKey(shipmentId)],
  });
}

export function useArchiveContainer(shipmentId: string) {
  return useOpsMutation<W<{ containerId: string }>, null>({
    shipmentId,
    mutationFn: ({ containerId, opts }) => containersApi.archive(shipmentId, containerId, opts),
    optimistic: { key: () => containersKey(shipmentId), apply: (old, { containerId }) => (Array.isArray(old) ? (old as Container[]).filter((c) => c.id !== containerId) : old) },
  });
}

export function useAddContent(shipmentId: string) {
  return useOpsMutation<W<{ containerId: string; body: ContainerContentCreate }>, Container>({
    shipmentId,
    create: true,
    mutationFn: ({ containerId, body, opts }, { idempotencyKey }) => containersApi.addContent(shipmentId, containerId, body, { ...opts, idempotencyKey }),
    optimistic: {
      key: () => containersKey(shipmentId),
      apply: (old, { containerId, body }) =>
        patchById<Container>(old, containerId, (c) => ({
          ...c,
          contents: [
            ...(c.contents ?? []),
            {
              id: `optimistic-${Date.now()}`,
              container_id: containerId,
              shipment_line_id: body.shipment_line_id,
              packages_count: body.packages_count,
              net_weight: body.net_weight == null ? null : String(body.net_weight),
              gross_weight: body.gross_weight == null ? null : String(body.gross_weight),
              weight_unit: body.weight_unit ?? null,
              volume: body.volume == null ? null : String(body.volume),
              volume_unit: body.volume_unit ?? null,
            },
          ],
        })),
    },
    invalidate: () => [packingListKey(shipmentId)],
  });
}

export function useUpdateContent(shipmentId: string) {
  return useOpsMutation<W<{ containerId: string; contentId: string; body: ContainerContentUpdate }>, Container>({
    shipmentId,
    mutationFn: ({ containerId, contentId, body, opts }) => containersApi.updateContent(shipmentId, containerId, contentId, body, opts),
    optimistic: {
      key: () => containersKey(shipmentId),
      apply: (old, { containerId, contentId, body }) => {
        if (!Array.isArray(old)) return old;
        const list = old as Container[];
        const moving = list.find((c) => c.id === containerId)?.contents?.find((x) => x.id === contentId);
        if (!moving) return old;
        const target = body.container_id ?? containerId;
        const patched = { ...moving, ...defined(body), container_id: target } as typeof moving;
        for (const k of ["net_weight", "gross_weight", "volume"] as const) if (patched[k] !== null && patched[k] !== undefined) patched[k] = String(patched[k]);
        return list.map((c) => {
          let contents = (c.contents ?? []).filter((x) => x.id !== contentId);
          if (c.id === target) contents = [...contents, patched];
          return { ...c, contents };
        });
      },
    },
    invalidate: () => [packingListKey(shipmentId)],
  });
}

export function useRemoveContent(shipmentId: string) {
  return useOpsMutation<W<{ containerId: string; contentId: string }>, null>({
    shipmentId,
    mutationFn: ({ containerId, contentId, opts }) => containersApi.removeContent(shipmentId, containerId, contentId, opts),
    optimistic: { key: () => containersKey(shipmentId), apply: (old, { containerId, contentId }) => patchById<Container>(old, containerId, (c) => ({ ...c, contents: (c.contents ?? []).filter((x) => x.id !== contentId) })) },
    invalidate: () => [packingListKey(shipmentId)],
  });
}
