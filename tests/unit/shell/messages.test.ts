import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import messages from "@/messages/en/shell.json";

/** Every literal t("…") key the shell uses exists in messages/en/shell.json. */
function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files(p, out);
    else if (/\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

function has(key: string): boolean {
  let node: unknown = messages;
  for (const part of key.split(".")) {
    if (!node || typeof node !== "object" || !(part in node)) return false;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === "string";
}

describe("shell messages", () => {
  const roots = ["components/shell", "app/(auth)", "app/(app)/search", "app/(app)/settings/profile", "app/not-found.tsx"];
  const sources = roots.flatMap((r) => (statSync(r).isDirectory() ? files(r) : [r])).filter((f) => !f.includes("__tests__"));

  it("finds the shell's sources", () => {
    expect(sources.length).toBeGreaterThan(20);
  });

  it("has every key used", () => {
    const missing: string[] = [];
    for (const f of sources) {
      const src = readFileSync(f, "utf8");
      if (!/useT|getShellT/.test(src)) continue;
      for (const m of src.matchAll(/\bt\("([^"]+)"/g)) if (!has(m[1])) missing.push(`${f}: ${m[1]}`);
    }
    expect(missing).toEqual([]);
  });

  it("has every dynamic family complete", () => {
    for (const k of ["task_assigned", "task_reminder", "mention", "approval_waiting", "cutoff_near", "payment_overdue", "shipment_alert", "export_ready"]) expect(has(`profile.kinds.${k}`), k).toBe(true);
    for (const r of ["owner", "admin", "sales", "operations", "purchasing", "finance", "viewer"]) expect(has(`roles.${r}`), r).toBe(true);
    for (const g of ["general", "navigation", "lists", "records", "approvals"]) expect(has(`shortcuts.group.${g}`), g).toBe(true);
    for (const s of ["recent", "records", "pages", "actions"]) expect(has(`palette.section.${s}`), s).toBe(true);
    for (const d of ["today", "yesterday", "earlier"]) expect(has(`notifications.day.${d}`), d).toBe(true);
  });

  it("never says agent", () => {
    expect(JSON.stringify(messages)).not.toMatch(/\bagents?\b/i);
  });
});
