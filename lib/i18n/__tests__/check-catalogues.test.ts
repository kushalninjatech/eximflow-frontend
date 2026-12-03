import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkCatalogues, icuSignature, samePlaceholders } from "@/scripts/check-catalogues.mjs";

const FIXTURES = join(process.cwd(), "lib/i18n/__tests__/fixtures");
const run = (...args: string[]) => spawnSync(process.execPath, ["scripts/check-catalogues.mjs", ...args], { encoding: "utf8" });

describe("AC5 check-catalogues", () => {
  it("passes on today's catalogues (and the generated locale files are fresh)", () => {
    const { failures, reports } = checkCatalogues({ dir: "messages" });
    expect(failures).toEqual([]);
    // Incomplete locales are reported, not failed.
    expect(reports.some((r) => r.startsWith("zh-Hans:"))).toBe(true);
    const gen = spawnSync(process.execPath, ["scripts/gen-locales.mjs", "--check"], { encoding: "utf8" });
    expect(gen.status, gen.stderr).toBe(0);
    const cli = run();
    expect(cli.status, cli.stderr).toBe(0);
    expect(cli.stdout).toContain("catalogues ok");
  });

  it("fails on a placeholder mismatch, a stray key and an empty string, and exits non-zero", () => {
    const dir = join(FIXTURES, "broken/messages");
    const { failures } = checkCatalogues({ dir });
    const text = failures.join("\n");
    expect(text).toMatch(/es\/common\.json greeting: placeholders differ from English/);
    expect(text).toMatch(/es\/common\.json kind: placeholders differ from English/); // select cases must match
    expect(text).toMatch(/es\/common\.json help: placeholders differ from English/); // rich-text tag dropped
    expect(text).toMatch(/es\/common\.json extra: stray key/);
    expect(text).toMatch(/es\/common\.json title: empty string/);
    expect(text).not.toMatch(/ count: /); // a translated plural with its own words is fine

    const cli = run("--dir", dir);
    expect(cli.status).toBe(1);
    expect(cli.stderr).toContain("stray key");
    expect(cli.stderr).toContain("empty string");
    expect(cli.stderr).toContain("placeholders differ");
  });

  it("reports missing keys of a locale still being translated, and fails them once the locale is offered", () => {
    const dir = join(FIXTURES, "partial/messages");
    const partial = checkCatalogues({ dir });
    // Also: es keeps English's intentional "" (common.suffix) and ja writes {count} for a plural: both fine.
    expect(partial.failures).toEqual([]);
    expect(partial.reports).toEqual([expect.stringMatching(/^ja: 7 key\(s\) still in English \(2\/3 namespaces\)$/)]);
    expect(run("--dir", dir).status).toBe(0);

    const offered = checkCatalogues({ dir, available: ["es", "ja"] });
    expect(offered.failures).toEqual(
      expect.arrayContaining([expect.stringContaining("ja/common.json actions.cancel: missing"), expect.stringContaining("ja/print.json: missing namespace")]),
    );
  });
});

describe("ICU placeholder signature", () => {
  it("lists arguments, formatted arguments, plural and select arguments and tags", () => {
    expect(icuSignature("Hello {name}")).toEqual(["name"]);
    expect(icuSignature("Due {at, date, short} for {n, number}")).toEqual(["at, date, short", "n, number"]);
    expect(icuSignature("{count, plural, one {# item from {who}} other {# items from {who}}}")).toEqual(["count, plural", "who"]);
    expect(icuSignature("{kind, select, b {B} a {A} other {X}}")).toEqual(["kind, select: a|b|other"]);
    expect(icuSignature("Read <b>this</b> and <link>that</link>")).toEqual(["<b>", "<link>"]);
  });
  it("treats quoted braces and a top-level } as text, as next-intl does", () => {
    expect(icuSignature("'{%' {tag} '%}' is never closed.")).toEqual(["tag"]);
    expect(icuSignature("It''s {n}")).toEqual(["n"]);
  });
  it("rejects broken syntax and a plural without other", () => {
    expect(() => icuSignature("Hello {name")).toThrow();
    expect(() => icuSignature("{count, plural, one {# item}}")).toThrow(/other/);
  });
  it("lets a single-plural-form language write {count} for an English plural, nothing else", () => {
    expect(samePlaceholders(["count, plural"], ["count"])).toBe(true);
    expect(samePlaceholders(["count, plural"], ["count, number"])).toBe(true);
    expect(samePlaceholders(["count, plural"], ["total"])).toBe(false);
    expect(samePlaceholders(["name"], ["name", "extra"])).toBe(false);
    expect(samePlaceholders(["at, date, short"], ["at, date, long"])).toBe(false);
  });
});
