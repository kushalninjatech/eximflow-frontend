import { describe, expect, it, vi } from "vitest";
import { aiOff } from "../ai";
import { uniq } from "../data";

describe("uniq", () => {
  it("is <label> E2E <timestamp36>", () => {
    const t = Date.UTC(2030, 0, 1);
    expect(uniq("Party", () => t)).toBe(`Party E2E ${t.toString(36)}`);
  });

  it("never repeats, even within one millisecond", () => {
    const now = () => 1_000;
    const names = new Set(Array.from({ length: 50 }, () => uniq("Same", now)));
    expect(names.size).toBe(50);
  });
});

describe("aiOff", () => {
  it("turns AI off for the workspace as its owner and restores the previous mode", async () => {
    const calls: { url: string; method?: string; body?: string; auth?: string }[] = [];
    const fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), method: init?.method, body: init?.body as string | undefined, auth: (init?.headers as Record<string, string>).Authorization });
      return new Response(JSON.stringify({ workspace_mode: "shadow" }), { status: 200 });
    }) as unknown as typeof globalThis.fetch;
    const restore = await aiOff("nordhafen", { baseUrl: "http://api.test/api/v1", fetch });
    await restore();
    expect(calls.map((c) => `${c.method} ${c.url} ${c.body ?? ""}`)).toEqual([
      "GET http://api.test/api/v1/ai/features ",
      'PUT http://api.test/api/v1/ai/features/all {"enabled":false}',
      'PUT http://api.test/api/v1/ai/features/all {"mode":"shadow"}',
    ]);
    expect(new Set(calls.map((c) => c.auth))).toEqual(new Set(["Bearer fake:org_demo_nordhafen:demo_eu_owner"]));
  });
});
