"use client";

/** Reference data the packing screens check against (units, package and container types), from lib/api/reference. */
import { useMemo } from "react";
import { useContainerTypes, usePackageTypes, useUnits } from "@/lib/api/reference";
import { UnitConverter, unitFacts, type ProductUnitsRead, type UnitRead } from "@/lib/api/products";

function asArray<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  const items = (data as { items?: unknown } | undefined)?.items;
  return Array.isArray(items) ? (items as T[]) : [];
}

export function useUnitReference() {
  const units = useUnits();
  const packages = usePackageTypes();
  const containers = useContainerTypes();
  return useMemo(() => {
    const unitList = asArray<UnitRead>(units.data);
    const packageList = asArray<{ code: string; name: string }>(packages.data);
    const containerList = asArray<{ code: string; description: string }>(containers.data);
    return {
      loading: units.isLoading || packages.isLoading || containers.isLoading,
      units: unitList,
      facts: unitFacts(unitList),
      packageTypes: new Set(packageList.map((p) => p.code)),
      packageName: (code: string) => packageList.find((p) => p.code === code)?.name ?? code,
      containerTypes: new Set(containerList.map((c) => c.code)),
      containerName: (code: string) => containerList.find((c) => c.code === code)?.description ?? code,
      unitName: (code: string) => unitList.find((u) => u.code === code)?.name ?? code,
    };
  }, [units.data, packages.data, containers.data, units.isLoading, packages.isLoading, containers.isLoading]);
}

/** The product's unit converter from its saved conversions and the reference facts. */
export function converterFor(units: ProductUnitsRead | undefined, facts: ReturnType<typeof unitFacts>, base: string): UnitConverter {
  return UnitConverter.of(units?.base_unit ?? base, (units?.conversions ?? []).map((c) => ({ unit: c.unit, factor: c.factor })), facts);
}
