import type { CountryPackDetail, CountryPackList } from "./logic";

/** Country packs (SET-11). Changing which packs are on needs `settings:manage`. */
export interface CountryPacksApi {
  list(): Promise<CountryPackList>;
  get(code: string): Promise<CountryPackDetail>;
  /** The destination packs to enable; the home pack is always on and must not be sent. */
  setEnabled(codes: string[]): Promise<CountryPackList>;
}
