import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { baselineFrom, compare, normalisePath } from "../../scripts/smoke-compare.mjs";

const script = join(process.cwd(), "scripts/smoke-compare.mjs");
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const call = (method: string, url: string, status: number) => ({ method, url, status });
const visit = (route: string, failing: ReturnType<typeof call>[] = [], extra: Record<string, unknown> = {}) => ({
  route, url: route, status: 200, errText: null, navErr: null, failing, ...extra,
});

function cli(run: unknown, baseline: unknown, ...rest: string[]) {
  const dir = mkdtempSync(join(tmpdir(), "smoke-compare-"));
  dirs.push(dir);
  writeFileSync(join(dir, "run.json"), JSON.stringify(run));
  writeFileSync(join(dir, "base.json"), JSON.stringify(baseline));
  const r = spawnSync("node", [script, join(dir, "run.json"), join(dir, "base.json"), ...rest], { encoding: "utf8" });
  return { code: r.status, out: r.stdout, err: r.stderr, dir };
}

describe("AC1 smoke-compare", () => {
  const baseline = { demo_owner: { "/a": ["GET /api/v1/x 404"], "/shipments/[id]": ["GET /api/v1/shipments/{id}/trips 404"], "/cal": ["@error", "GET /api/v1/cal 404"] } };

  it("normalises ids so runs compare", () => {
    expect(normalisePath("/api/v1/shipments/01a2315c-d594-77c2-8a25-b9f3724b3494/trips?x=1")).toBe("/api/v1/shipments/{id}/trips");
    expect(normalisePath("/api/v1/shipments/EXP-0418")).toBe("/api/v1/shipments/{id}");
    expect(normalisePath("/api/v1/me/nav-counts")).toBe("/api/v1/me/nav-counts");
  });

  it("passes when every failure is expected (ids differ, query ignored)", () => {
    const run = [visit("/a", [call("GET", "/api/v1/x?y=1", 404)]), visit("/shipments/[id]", [call("GET", "/api/v1/shipments/01a2315c-d594-77c2-8a25-b9f3724b3494/trips", 404)]), visit("/cal", [call("GET", "/api/v1/cal", 404)], { errText: "Couldn’t load this" })];
    expect(compare(run, baseline)).toEqual({ regressions: [], improvements: [] });
  });

  it("fails on a new failing call", () => {
    const run = [visit("/a", [call("GET", "/api/v1/x", 404), call("GET", "/api/v1/y", 500)])];
    expect(compare(run, baseline).regressions).toEqual(["/a: new failing call GET /api/v1/y 500"]);
  });

  it("fails on a same call with a different status", () => {
    expect(compare([visit("/a", [call("GET", "/api/v1/x", 500)])], baseline).regressions).toHaveLength(1);
  });

  it("fails when an ok route becomes error (error text, navigation error, 5xx page)", () => {
    for (const extra of [{ errText: "Something went wrong" }, { navErr: "Timeout" }, { status: 500 }]) {
      const r = compare([visit("/ok", [], extra)], baseline).regressions;
      expect(r).toEqual(["/ok: was ok, now shows its error state"]);
    }
  });

  it("fails on a route with no baseline entry that has any failing call", () => {
    expect(compare([visit("/new", [call("POST", "/api/v1/z", 403)])], baseline).regressions).toEqual(["/new: new failing call POST /api/v1/z 403"]);
  });

  it("merges several visits of one route", () => {
    const run = [visit("/a", [call("GET", "/api/v1/x", 404)]), visit("/a", [call("GET", "/api/v1/q", 404)])];
    expect(compare(run, baseline).regressions).toEqual(["/a: new failing call GET /api/v1/q 404"]);
  });

  it("reports improvements without failing", () => {
    const run = [visit("/a"), visit("/cal", [call("GET", "/api/v1/cal", 404)])];
    const { regressions, improvements } = compare(run, baseline);
    expect(regressions).toEqual([]);
    expect(improvements).toEqual(["/a: GET /api/v1/x 404 no longer fails", "/cal: no longer shows its error state"]);
  });

  it("ignores skipped visits and reads the named section", () => {
    const run = [{ route: "/a", url: null, skipped: "no sample" }, visit("/v", [call("GET", "/api/v1/v", 403)])];
    expect(compare(run, { demo_viewer: { "/v": ["GET /api/v1/v 403"] } }, "demo_viewer").regressions).toEqual([]);
    expect(compare(run, { demo_viewer: { "/v": ["GET /api/v1/v 403"] } }).regressions).toHaveLength(1);
  });

  it("CLI exits 1 on a regression and prints it, 0 otherwise and prints improvements", () => {
    const bad = cli([visit("/a", [call("GET", "/api/v1/new", 404)])], baseline);
    expect(bad.code).toBe(1);
    expect(bad.err).toContain("/a: new failing call GET /api/v1/new 404");
    const good = cli([visit("/a"), visit("/cal", [call("GET", "/api/v1/cal", 404)], { errText: "Couldn’t load this" }), visit("/shipments/[id]", [call("GET", "/api/v1/shipments/1234567/trips", 404)])], baseline);
    expect(good.code).toBe(0);
    expect(good.out).toContain("baseline can shrink");
    expect(good.out).toContain("/a: GET /api/v1/x 404 no longer fails");
  });

  it("CLI exits 2 on unreadable input", () => {
    const r = spawnSync("node", [script, "/nope/run.json", "/nope/base.json"], { encoding: "utf8" });
    expect(r.status).toBe(2);
  });

  it("--init writes the run's failures as the section, and that baseline then passes", () => {
    const run = [visit("/a", [call("GET", "/api/v1/x", 404)]), visit("/cal", [call("GET", "/api/v1/cal", 404)], { errText: "Couldn’t load this" }), visit("/fine")];
    const { dir } = cli(run, {});
    const init = spawnSync("node", [script, "--init", join(dir, "run.json"), join(dir, "new.json"), "demo_owner"], { encoding: "utf8" });
    expect(init.status).toBe(0);
    const written = JSON.parse(readFileSync(join(dir, "new.json"), "utf8"));
    expect(written).toEqual({ demo_owner: { "/a": ["GET /api/v1/x 404"], "/cal": ["GET /api/v1/cal 404", "@error"] } });
    expect(baselineFrom(run)).toEqual(written.demo_owner);
    expect(compare(run, written).regressions).toEqual([]);
    // a second run (the writes) merges into the same section instead of replacing it
    writeFileSync(join(dir, "w.json"), JSON.stringify([visit("write:add-task", [call("POST", "/api/v1/tasks", 403)], { errText: "write failed" })]));
    spawnSync("node", [script, "--init", join(dir, "w.json"), join(dir, "new.json")], { encoding: "utf8" });
    const merged = JSON.parse(readFileSync(join(dir, "new.json"), "utf8")).demo_owner;
    expect(Object.keys(merged)).toEqual(["/a", "/cal", "write:add-task"]);
  });

  it("the committed fixtures pass (the §8 command)", () => {
    const r = spawnSync("node", [script, "tests/fixtures/smoke-run.json", "tests/fixtures/smoke-baseline.json"], { encoding: "utf8" });
    expect(r.status).toBe(0);
  });
});

describe("AC3 the smoke CI job", () => {
  const yml = readFileSync(join(process.cwd(), ".github/workflows/ci.yml"), "utf8");
  const job = yml.slice(yml.indexOf("\n  smoke:"));

  it("is a job of the workflow, after the existing ones, with a 40 minute limit", () => {
    expect(yml).toMatch(/^jobs:\n {2}check:/m);
    expect(yml.indexOf("\n  check:")).toBeLessThan(yml.indexOf("\n  e2e:"));
    expect(yml.indexOf("\n  e2e:")).toBeLessThan(yml.indexOf("\n  smoke:"));
    expect(job).toMatch(/timeout-minutes: 40/);
  });

  it("runs only on push to dev and PRs into dev", () => {
    expect(yml).toMatch(/push:\n\s+branches: \[main, dev\]\n\s+pull_request:/);
    expect(job).toContain("github.ref == 'refs/heads/dev'");
    expect(job).toContain("github.base_ref == 'dev'");
  });

  it("checks out the backend at dev, runs the three smokes and uploads the results", () => {
    expect(job).toMatch(/repository: kushalninjatech\/eximflow-backend\n\s+ref: dev/);
    expect(job).toContain("scripts/http-smoke.mjs demo_owner smoke-out/smoke-owner.json");
    expect(job).toContain("scripts/http-smoke.mjs demo_viewer smoke-out/smoke-viewer.json");
    expect(job).toContain("--writes");
    expect(job).toContain("scripts/smoke-compare.mjs");
    expect(job).toMatch(/actions\/upload-artifact@v4\n\s+if: always\(\)/);
    expect(job).toContain("smoke-out/");
    expect(job).not.toMatch(/secrets\./);
  });

  it("starts the backend with fake providers", () => {
    for (const v of ["AUTH_PROVIDER: fake", "LLM_PROVIDER_MODE: fake", "EMBEDDING_PROVIDER: fake", "APP_ENV: development", "make migrate", "app.seed demo"]) expect(job).toContain(v);
    expect(job).toContain(`CORS_ORIGINS: '["http://localhost:3098"]'`);
  });

  it("uses only two-space YAML indentation and no tabs (parsed with PyYAML/actionlint separately)", () => {
    expect(yml).not.toMatch(/\t/);
    for (const line of yml.split("\n")) expect(line.length - line.trimStart().length).toSatisfy((n: number) => n % 2 === 0);
  });
});
