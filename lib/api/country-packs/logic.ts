/**
 * Country packs (SET-11): which jurisdictions' rules the workspace uses (home pack always on, destination packs
 * enabled per trade lane) and their effective-dated parameters (realisation period, rates, thresholds).
 */
import type { Schema } from "@/lib/api/core/typed";

export type CountryPackList = Schema<"CountryPackList">;
export type CountryPackSummary = Schema<"CountryPackSummary">;
export type CountryPackDetail = Schema<"CountryPackDetail">;
export type PackParameter = Schema<"ParameterRead">;

/** The parameter value in force on a date (YYYY-MM-DD), or undefined. */
export function valueOn(params: readonly PackParameter[], key: string, date: string): PackParameter | undefined {
  return params
    .filter((p) => p.key === key && (!p.effective_from || p.effective_from <= date) && (!p.effective_to || p.effective_to >= date))
    .sort((a, b) => (b.effective_from ?? "").localeCompare(a.effective_from ?? ""))[0];
}

export interface ParameterTimeline {
  key: string;
  label: string;
  unit: string | null;
  current: PackParameter | undefined;
  /** Oldest first. */
  history: PackParameter[];
  upcoming: PackParameter[];
}

/** Group a pack's parameters by key: what applies today, what came before, what is announced. */
export function parameterTimelines(params: readonly PackParameter[], today: string): ParameterTimeline[] {
  const keys = [...new Set(params.map((p) => p.key))];
  return keys.map((key) => {
    const all = params.filter((p) => p.key === key).sort((a, b) => (a.effective_from ?? "").localeCompare(b.effective_from ?? ""));
    const current = valueOn(all, key, today);
    return {
      key,
      label: all[0].label,
      unit: all[0].unit,
      current,
      history: all.filter((p) => p !== current && (p.effective_to ?? "9999") < today),
      upcoming: all.filter((p) => p !== current && (p.effective_from ?? "") > today),
    };
  });
}

/** The PUT body after toggling one pack (the home pack never appears in it). */
export function toggledCodes(list: Pick<CountryPackList, "enabled" | "home">, code: string, on: boolean): string[] {
  const set = new Set(list.enabled.filter((c) => c !== list.home));
  if (on) set.add(code);
  else set.delete(code);
  set.delete(list.home);
  return [...set].sort();
}

export function canToggle(pack: Pick<CountryPackSummary, "home">): boolean {
  return !pack.home;
}

/** Order for SET-11: home first, enabled next, then by name. */
export function sortPacks<T extends Pick<CountryPackSummary, "home" | "enabled" | "name">>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => Number(b.home) - Number(a.home) || Number(b.enabled) - Number(a.enabled) || a.name.localeCompare(b.name));
}

/** Parameters whose value someone should confirm against the cited source (`verify` set). */
export function needsVerification(params: readonly PackParameter[]): PackParameter[] {
  return params.filter((p) => p.current && p.verify);
}
