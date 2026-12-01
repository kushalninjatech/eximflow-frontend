import { expect, test } from "@playwright/test";

/** Every route in the product. Each must render without console errors and never scroll sideways. */
const ROUTES = [
  "/",
  "/shipments",
  "/shipments/EXP-0418",
  "/shipments/EXP-0409",
  "/documents",
  "/documents/doc-bl-0409",
  "/approvals",
  "/inbox",
  "/purser",
  "/orders",
  "/parties",
  "/payments",
  "/rule-packs",
  "/automations",
  "/integrations",
  "/settings",
  "/onboarding",
];

for (const route of ROUTES) {
  test(`renders ${route}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(e.message));

    const res = await page.goto(route);
    expect(res?.status(), "HTTP status").toBeLessThan(400);
    await expect(page.locator("h1").first()).toBeAttached();
    await page.waitForLoadState("networkidle");

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, "horizontal page overflow (px)").toBeLessThanOrEqual(1);

    const text = await page.locator("body").innerText();
    expect(text, 'UI must not say "agent"').not.toMatch(/\bagents?\b/i);

    expect(errors, "console errors").toEqual([]);
  });
}

test("unknown route shows not found", async ({ page }) => {
  const res = await page.goto("/no-such-page");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "This page doesn’t exist" })).toBeVisible();
});

test("sidebar or bottom tabs navigate", async ({ page, isMobile }) => {
  await page.goto("/");
  if (isMobile) {
    await page.getByRole("navigation", { name: "Primary mobile" }).getByRole("link", { name: /Shipments/ }).click();
  } else {
    await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: /Shipments/ }).click();
  }
  await expect(page).toHaveURL(/\/shipments$/);
});

test("command palette jumps to a page", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard shortcut is desktop-only");
  await page.goto("/");
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("combobox", { name: /Search pages/ }).or(page.getByLabel("Search pages or ask Purser")).fill("payments");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/payments$/);
});
