import type { NumberingSeries, NumberingSeriesWrite, NumberPreview } from "./logic";

/** Numbering series (SET-09). Writes need `settings:manage`. */
export interface NumberingApi {
  list(): Promise<NumberingSeries[]>;
  /** Create or change one series; `ifMatch` = `etagOf(series)` when it exists. */
  put(key: string, body: NumberingSeriesWrite, ifMatch?: string): Promise<NumberingSeries>;
  preview(key: string): Promise<NumberPreview>;
}
