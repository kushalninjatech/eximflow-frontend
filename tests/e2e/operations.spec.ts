import { expect, test } from "@playwright/test";

test("operations shows the morning summary and opens a shipment", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: /Good (morning|afternoon|evening), Priya/ })).toBeVisible();
  await expect(page.getByText("Next hard cut-off")).toBeVisible();
  await expect(page.getByText("tasks done overnight")).toBeVisible();
  await page.getByRole("tab", { name: /At sea/ }).click();
  await expect(page.locator("a:visible", { hasText: "EXP-0402" })).toBeVisible();
  await page.screenshot({ path: `tests/e2e/.screens/operations-${test.info().project.name}.png`, fullPage: true });
});
