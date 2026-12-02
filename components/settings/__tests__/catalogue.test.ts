import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import settings from "@/messages/en/settings.json";
import onboarding from "@/messages/en/onboarding.json";
import data from "@/messages/en/data.json";
import { ALL_PERMISSIONS, ROLE_ORDER, PERMISSION_GROUPS } from "@/lib/api/roles/logic";
import { DOC_TYPE_ORDER } from "@/lib/api/document-templates/logic";
import { SUBJECT_LABELS } from "@/lib/api/workspace-audit/logic";
import { DEFAULT_SERIES } from "@/lib/api/numbering/logic";
import { STAGE_ORDER } from "@/lib/api/rule-packs";
import { STEPS, CHECKLIST } from "@/lib/api/onboarding/logic";
import { CATALOGUE } from "@/lib/api/integrations/logic";
import { MASTER_KINDS, PLACE_KINDS, PROBLEM_COPY, UNIT_KINDS } from "@/lib/api/master-lists";
import { SETTINGS_SECTIONS, GROUP_LABELS } from "../sections";
import { apiErrorFrom, fieldErrorsOf } from "@/lib/api/core/errors";
import { fieldError, flattenErrors, throwIfErrors } from "../kit";

type Tree = Record<string, unknown>;
const has = (tree: Tree, path: string) => path.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Tree)[k] : undefined), tree) !== undefined;
const missing = (tree: Tree, paths: string[]) => paths.filter((p) => !has(tree, p));

describe("catalogue covers every enum the screens label at run time", () => {
  it("settings", () => {
    expect(missing(settings, ALL_PERMISSIONS.map((p) => `perm.${p.replace(":", "_")}`))).toEqual([]);
    expect(missing(settings, ROLE_ORDER.flatMap((r) => [`roleNames.${r}`, `roleDescriptions.${r}`]))).toEqual([]);
    expect(missing(settings, PERMISSION_GROUPS.map((g) => `permGroups.${g.key}`))).toEqual([]);
    expect(missing(settings, DOC_TYPE_ORDER.map((d) => `templates.types.${d}`))).toEqual([]);
    expect(missing(settings, Object.keys(SUBJECT_LABELS).map((s) => `audit.subjects.${s}`))).toEqual([]);
    expect(missing(settings, Object.keys(DEFAULT_SERIES).map((s) => `numbering.series.${s}`))).toEqual([]);
    expect(missing(settings, STAGE_ORDER.map((s) => `rulePacks.stages.${s}`))).toEqual([]);
    expect(missing(settings, SETTINGS_SECTIONS.flatMap((s) => [`sections.${s.key}.label`, `sections.${s.key}.description`]))).toEqual([]);
    expect(missing(settings, Object.keys(GROUP_LABELS).map((g) => `groups.${g}`))).toEqual([]);
    expect(missing(settings, CATALOGUE.filter((c) => c.via === "planned").map((c) => `integrations.planned.${c.key}`))).toEqual([]);
    expect(missing(settings, UNIT_KINDS.map((u) => `lists.master.unitKinds.${u}`))).toEqual([]);
    expect(missing(settings, PLACE_KINDS.map((p) => `lists.master.placeKinds.${p}`))).toEqual([]);
    expect(missing(settings, ["seaport", "rail", "road", "airport", "icd"].map((f) => `lists.master.portFunctions.${f}`))).toEqual([]);
    expect(missing(settings, Object.keys(PROBLEM_COPY).map((c) => `lists.master.problems.${c}`))).toEqual([]);
    const perKind = ["ownTitle", "ownMeta", "add", "addConfirm", "codeHelp", "codePlaceholder", "namePlaceholder", "empty.title", "empty.body", "searchStandard"];
    expect(missing(settings, MASTER_KINDS.flatMap((k) => perKind.map((x) => `lists.master.${k}.${x}`)))).toEqual([]);
  });
  it("every logic-layer message key (tSetup) is in the settings catalogue", () => {
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? (f === "__tests__" ? [] : walk(join(dir, f))) : f.endsWith(".ts") ? [join(dir, f)] : []));
    const keys = walk(join(process.cwd(), "lib/api")).flatMap((f) => [...readFileSync(f, "utf8").matchAll(/tSetup\("(logic\.[\w.]+)"/g)].map((m) => m[1]));
    expect(keys.length).toBeGreaterThan(100);
    expect(missing(settings, [...new Set(keys)])).toEqual([]);
  });
  it("onboarding and data", () => {
    expect(missing(onboarding, [...STEPS.map((s) => `steps.${s.key}.title`), "steps.ready.title"])).toEqual([]);
    expect(missing(onboarding, CHECKLIST.map((c) => `checklist.${c.key}`))).toEqual([]);
    expect(missing(onboarding, STAGE_ORDER.map((s) => `lanes.stages.${s}`))).toEqual([]);
    expect(missing(data, ["sales_invoice", "credit_note", "debit_note", "receipt", "bank_charges", "forex_gain_loss", "ledger", "party"].map((k) => `tally.kinds.${k}`))).toEqual([]);
  });
});

describe("form error helpers", () => {
  it("raise 422s that land on fields", () => {
    expect(fieldErrorsOf(fieldError("tax_id", "Bad").problem)).toEqual({ tax_id: "Bad" });
    expect(() => throwIfErrors({})).not.toThrow();
    try {
      throwIfErrors({ "address.city": "Enter the city." });
    } catch (err) {
      expect((err as ReturnType<typeof apiErrorFrom>).fieldErrors).toEqual({ "address.city": "Enter the city." });
      try {
        flattenErrors("address")(err);
      } catch (flat) {
        expect((flat as ReturnType<typeof apiErrorFrom>).fieldErrors).toEqual({ city: "Enter the city." });
      }
    }
  });
});
