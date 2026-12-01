import { expect, test, type Page } from "@playwright/test";

/**
 * F0 core: theme (no flash, system/light/dark), density, locale + RTL + pseudo-locale, demo auth and route
 * protection. Screenshots for visual review land in $E2E_SHOTS when set.
 */

const SHOTS = process.env.E2E_SHOTS;


function base(): string {
  return process.env.E2E_BASE_URL ?? `http://localhost:${process.env.E2E_PORT ?? 3100}`;
}

async function setCookies(page: Page, values: Record<string, string>) {
  const { hostname } = new URL(base());
  await page.context().addCookies(Object.entries(values).map(([name, value]) => ({ name, value, domain: hostname, path: "/" })));
}

test.describe("theme", () => {
  test("applies a dark preference before first paint", async ({ page }) => {
    await setCookies(page, { ef_theme: "dark", ef_demo_subject: "demo_owner" });
    // Read the attribute as soon as the document is parsed: the head script must already have run.
    await page.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        (window as unknown as { __themeAtParse: string | null }).__themeAtParse = document.documentElement.getAttribute("data-theme");
      });
    });
    await page.goto("/");
    expect(await page.evaluate(() => (window as unknown as { __themeAtParse: string | null }).__themeAtParse)).toBe("dark");
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bg).toBe("rgb(15, 21, 32)");
  });

  test("follows the system when the preference is system", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await setCookies(page, { ef_demo_subject: "demo_owner" });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("html")).toHaveAttribute("data-theme-pref", "system");
    await page.emulateMedia({ colorScheme: "light" });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });

  test("density cookie sets compact rows", async ({ page }) => {
    await setCookies(page, { ef_density: "compact", ef_demo_subject: "demo_owner" });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-density", "compact");
    const row = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--spacing-row").trim());
    expect(row).toBe("36px");
  });
});

test.describe("locale", () => {
  test("right-to-left locales set lang and dir on <html>", async ({ page }) => {
    await setCookies(page, { ef_locale: "ar", ef_demo_subject: "demo_owner" });
    await page.goto("/sign-in");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  });

  test("the pseudo-locale accents catalogue strings", async ({ page }) => {
    await setCookies(page, { ef_locale: "en-XA" });
    await page.goto("/sign-in");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^\[Šíĝñ íñ ţó ÉẋíɱƑļóŵ ~+\]$/);
  });

  test("Accept-Language picks a supported locale", async ({ browser }) => {
    const ctx = await browser.newContext({ locale: "he-IL", extraHTTPHeaders: { "Accept-Language": "he-IL,he;q=0.9" } });
    const page = await ctx.newPage();
    await page.goto(`${base()}/sign-in`);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await ctx.close();
  });
});

test.describe("auth", () => {
  test("mock mode signs a new visitor in as the owner", async ({ page }) => {
    const res = await page.goto("/approvals");
    expect(res?.status()).toBeLessThan(400);
    const c = await page.context().cookies();
    expect(c.find((x) => x.name === "ef_demo_subject")?.value).toBe("demo_owner");
  });

  test("demo sign-in by keyboard returns to the page asked for", async ({ page }) => {
    await page.goto("/sign-in?next=%2Fshipments");
    const owner = page.getByRole("radio", { name: /Asha Mehta/ });
    await expect(owner).toHaveAttribute("aria-checked", "true");
    await owner.focus();
    for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowDown");
    const finance = page.getByRole("radio", { name: /Meera Iyer/ });
    await expect(finance).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("button", { name: "Continue as Meera Iyer" })).toBeVisible();
    await page.keyboard.press("Enter");
    await page.waitForURL("**/shipments");
    const c = await page.context().cookies();
    expect(c.find((x) => x.name === "ef_demo_subject")?.value).toBe("demo_finance");
  });

  test("ignores off-site return paths", async ({ page }) => {
    await page.goto("/sign-in?next=%2F%2Fevil.example");
    await page.getByRole("button", { name: /Continue as/ }).click();
    await page.waitForURL((u) => u.pathname === "/");
  });

  test("sign-in has no horizontal scroll and keeps 44px targets on phones", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto("/sign-in");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    const h = await page.getByRole("button", { name: /Continue as/ }).evaluate((el) => el.getBoundingClientRect().height);
    expect(h).toBeGreaterThanOrEqual(44);
  });
});

test.describe("screenshots", () => {
  test.skip(!SHOTS, "set E2E_SHOTS=<dir> to capture");
  const routes = ["/sign-in", "/", "/shipments", "/approvals", "/settings", "/parties"];
  for (const theme of ["light", "dark"] as const) {
    for (const width of [390, 1024, 1440]) {
      test(`${theme} @ ${width}`, async ({ page }) => {
        test.skip(test.info().project.name !== "desktop", "desktop project only");
        test.setTimeout(120_000);
        await setCookies(page, { ef_theme: theme, ef_demo_subject: "demo_owner" });
        await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
        for (const r of routes) {
          await page.goto(r);
          await page.waitForLoadState("networkidle");
          await page.waitForTimeout(400);
          const name = `${theme}-${width}-${r === "/" ? "home" : r.slice(1).replace(/\//g, "_")}.png`;
          await page.screenshot({ path: `${SHOTS}/${name}` });
        }
      });
    }
  }
});

