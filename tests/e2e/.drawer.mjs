// Ad-hoc: open a dialog and screenshot. node tests/e2e/.drawer.mjs <out> <path> <buttonName> <name> <width> <theme> [cookies]
import { chromium } from "@playwright/test";
const [out, path, button, name, width, theme, extra = ""] = process.argv.slice(2);
const base = process.env.BASE ?? "http://localhost:3203";
const w = Number(width);
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, isMobile: w < 600, hasTouch: w < 600 });
await ctx.addCookies([{ name: "ef_theme", value: theme, url: base }, ...(extra ? extra.split(";").map((kv) => ({ name: kv.split("=")[0], value: kv.split("=")[1], url: base })) : [])]);
const page = await ctx.newPage();
await page.goto(base + path, { waitUntil: "networkidle" }).catch(() => {});
await page.waitForTimeout(800);
if (button) {
  for (const b of button.split(">")) {
    await page.getByRole("button", { name: new RegExp(b) }).first().click();
    await page.waitForTimeout(500);
  }
}
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/${name}-${w}-${theme}.png` });
await browser.close();
