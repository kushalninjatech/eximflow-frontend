// Dev-only helper (not a test): node tests/e2e/.shots.mjs <outdir> <path> [widths] [themes]
import { chromium } from "@playwright/test";
const [out, path, widthsArg = "1440", themesArg = "light", action = ""] = process.argv.slice(2);
const base = process.env.BASE ?? "http://localhost:3204";
const browser = await chromium.launch();
for (const theme of themesArg.split(",")) {
  for (const w of widthsArg.split(",").map(Number)) {
    const ctx = await browser.newContext({ viewport: { width: w, height: w < 600 ? 844 : 900 }, deviceScaleFactor: 1 });
    await ctx.addCookies([{ name: "ef_theme", value: theme, url: base }]);
    const page = await ctx.newPage();
    const errors = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(base + path, { waitUntil: "networkidle" });
    await page.waitForTimeout(1200);
    if (action) { await page.click(action).catch((e) => errors.push("click: " + e.message)); await page.waitForTimeout(900); }
    const name = `${out}/${path.replace(/[^a-z0-9]+/gi, "_")}_${w}_${theme}${action ? "_act" : ""}.png`;
    await page.screenshot({ path: name, fullPage: false });
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    console.log(name, scroll ? "HSCROLL" : "", errors.slice(0, 3).join(" | ").slice(0, 600));
    await ctx.close();
  }
}
await browser.close();
