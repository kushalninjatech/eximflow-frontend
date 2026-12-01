// Ad-hoc screenshots for visual review (not a test). Usage: node tests/e2e/.shoot.mjs <outdir> <path> [name] [widths] [themes]
import { chromium } from "@playwright/test";
const [out, path, name = "shot", widthsArg = "390,1024,1440", themesArg = "light,dark", extra = ""] = process.argv.slice(2);
const base = process.env.BASE ?? "http://localhost:3203";
const browser = await chromium.launch();
for (const theme of themesArg.split(",")) {
  for (const w of widthsArg.split(",").map(Number)) {
    const ctx = await browser.newContext({ viewport: { width: w, height: w < 600 ? 844 : 900 }, deviceScaleFactor: 1, isMobile: w < 600, hasTouch: w < 600 });
    await ctx.addCookies([{ name: "ef_theme", value: theme, url: base }, ...(extra ? extra.split(";").map((kv) => ({ name: kv.split("=")[0], value: kv.split("=")[1], url: base })) : [])]);
    const page = await ctx.newPage();
    await page.goto(base + path, { waitUntil: "networkidle" }).catch(() => {});
    await page.waitForTimeout(1200);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await page.screenshot({ path: `${out}/${name}-${w}-${theme}.png`, fullPage: false });
    console.log(name, w, theme, "overflow", over);
    await ctx.close();
  }
}
await browser.close();
