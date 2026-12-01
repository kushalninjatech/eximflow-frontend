/** Every print sample, by kind and id (gallery + mock adapter). */
import type { PrintKind, PrintSample } from "../types";
import { BANK_SAMPLES } from "./bank";
import { COMMERCIAL_SAMPLES } from "./commercial";
import { COMPLIANCE_SAMPLES } from "./compliance";
import { SHIPPING_SAMPLES } from "./shipping";

export const ALL_SAMPLES: PrintSample[] = [...COMMERCIAL_SAMPLES, ...SHIPPING_SAMPLES, ...BANK_SAMPLES, ...COMPLIANCE_SAMPLES];

export function samplesOf(kind: PrintKind): PrintSample[] {
  return ALL_SAMPLES.filter((s) => s.data.kind === kind);
}

export function findSample(kind: PrintKind, id: string): PrintSample | undefined {
  return ALL_SAMPLES.find((s) => s.data.kind === kind && s.id === id);
}
