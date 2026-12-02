import { expect, test } from "@playwright/test";

// Arabic UI (wave F8): right-to-left shell, Arabic catalogue and font, Latin references kept left to right.

const ROUTES = ["/", "/shipments", "/inbox", "/approvals", "/parties", "/payments/invoices", "/settings"];

test.beforeEach(async ({ page, baseURL }) => {
  const url = baseURL ?? "http://localhost:3000";
  await page.context().addCookies([
    { name: "ef_locale", value: "ar", url },
    { name: "ef_demo_subject", value: "demo_owner", url },
  ]);
});

for (const route of ROUTES) {
  test(`${route} reads right to left in Arabic with no sideways scroll`, async ({ page }) => {
    await page.goto(route);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("main").first()).toContainText(/[؀-ۿ]/);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test("navigation, Arabic font and switching back to English", async ({ page, isMobile }) => {
  await page.goto("/");
  const font = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  expect(font).toContain("Noto Sans Arabic");
  if (isMobile) {
    await expect(page.getByRole("link", { name: "الشحنات" }).first()).toBeVisible();
  } else {
    await expect(page.getByRole("navigation").getByRole("link", { name: "الشحنات" })).toBeVisible();
  }
  await page.context().addCookies([{ name: "ef_locale", value: "en", url: page.url() }]);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
});

test("record references stay left to right inside Arabic text", async ({ page }) => {
  await page.goto("/shipments");
  const ref = page.getByText(/^EXP-\d{4}$/).first();
  await expect(ref).toBeVisible();
  const direction = await ref.evaluate((el) => getComputedStyle(el).direction);
  expect(direction).toBe("ltr");
});
