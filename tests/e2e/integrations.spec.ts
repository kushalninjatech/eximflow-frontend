import { expect as baseExpect, test } from "@playwright/test";

// The shared dev server can be slow to compile on first hit; be patient rather than flaky.
const expect = baseExpect.configure({ timeout: 30_000 });
test.describe.configure({ timeout: 180_000 });

test("integrations: connect, reconnect, filter and disconnect", async ({ page }) => {
  await page.goto("/integrations");
  await expect(page.getByRole("heading", { name: "Tally Prime · local connector" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Gmail" })).toBeVisible();
  await expect(page.getByText("5 connected · AI only works with what you connect here").filter({ visible: true }).first()).toBeVisible();

  await page.screenshot({ path: `tests/e2e/.screens/integrations-${test.info().project.name}.png`, fullPage: true });

  // connect Outlook: connecting state, then connected
  const outlook = page.getByRole("article", { name: "Outlook / Microsoft 365" });
  await outlook.getByRole("button", { name: "Connect Outlook / Microsoft 365" }).click();
  await expect(outlook.getByText("Connected", { exact: true })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("status").filter({ hasText: "Outlook / Microsoft 365 connected" })).toBeVisible();

  // reconnect ICEGATE
  const icegate = page.getByRole("article", { name: "ICEGATE status" });
  await icegate.getByRole("button", { name: "Reconnect ICEGATE status" }).click();
  await expect(icegate.getByText("Connected", { exact: true })).toBeVisible({ timeout: 10_000 });

  // filter
  await page.getByRole("tab", { name: "Logistics" }).click();
  await expect(page.getByRole("heading", { name: "Gmail" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Container tracking" })).toBeVisible();
  await page.getByRole("tab", { name: "All" }).click();

  // manage → disconnect Gmail
  await page.getByRole("button", { name: "Manage Gmail" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText("What it can do")).toBeVisible();
  await sheet.getByRole("button", { name: "Disconnect", exact: true }).click();
  await sheet.getByRole("button", { name: "Disconnect Gmail" }).click();
  await expect(sheet.getByText("Not connected")).toBeVisible();
  await sheet.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByRole("article", { name: "Gmail" }).getByRole("button", { name: "Connect Gmail" })).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("integrations: ⌘F searches apps by name, category and what they do", async ({ page }) => {
  await page.goto("/integrations");
  await expect(page.getByRole("heading", { name: "Gmail" })).toBeVisible({ timeout: 60_000 });
  await page.keyboard.press("ControlOrMeta+f");
  const search = page.getByRole("searchbox", { name: "Search integrations" });
  await expect(search).toBeFocused();
  await search.fill("whatsapp");
  await expect(page.getByRole("heading", { name: "WhatsApp Business" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Gmail" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Tally Prime · local connector" })).toHaveCount(0);
  await search.fill("tracking");
  await expect(page.getByRole("heading", { name: "Container tracking" })).toBeVisible();
  await page.waitForTimeout(700); // let the entrance animations settle for the screenshot
  await page.screenshot({ path: `tests/e2e/.screens/integrations-search-${test.info().project.name}.png`, fullPage: true });
  await search.fill("nothing like this");
  await expect(page.getByText("No apps match “nothing like this”")).toBeVisible();
  await search.press("Escape");
  await expect(search).toHaveValue("");
  await expect(page.getByRole("heading", { name: "Gmail" })).toBeVisible();
});
