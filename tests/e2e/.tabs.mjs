// Ad-hoc: screenshot record tabs. node tests/e2e/.tabs.mjs <out> <partyId> <tabs,comma> <width> <theme> [cookies]
import { chromium } from "@playwright/test";
const [out, id, tabs, width, theme, extra = ""] = process.argv.slice(2);
const base = process.env.BASE ?? "http://localhost:3203";
const w = Number(width);
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, isMobile: w < 600, hasTouch: w < 600 });
await ctx.addCookies([{ name: "ef_theme", value: theme, url: base }, ...(extra ? extra.split(";").map((kv) => ({ name: kv.split("=")[0], value: kv.split("=")[1], url: base })) : [])]);
const page = await ctx.newPage();
for (const tab of tabs.split(",")) {
  await page.goto(`${base}/parties/${id}?tab=${tab}`, { waitUntil: "networkidle" }).catch(() => {});
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${out}/tab-${tab}-${w}-${theme}.png`, fullPage: true });
  console.log(tab, await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));
}
await browser.close();
