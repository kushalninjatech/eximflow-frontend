import type { Schema } from "@/lib/api/core/typed";

export type Container = Schema<"ContainerRead">;
export type ContainerContent = Schema<"ContainerContentRead">;
export type ContainerCreate = Schema<"ContainerCreate">;
/** ContainerCreate with `is_reefer` optional (defaults to false, or the reefer type's). */
export type ContainerCreateInput = Omit<ContainerCreate, "is_reefer"> & Partial<Pick<ContainerCreate, "is_reefer">>;
export type ContainerUpdate = Schema<"ContainerUpdate">;
export type ContainerContentCreate = Schema<"ContainerContentCreate">;
export type ContainerContentUpdate = Schema<"ContainerContentUpdate">;
export type ShipmentLine = Schema<"ShipmentLineRead">;
