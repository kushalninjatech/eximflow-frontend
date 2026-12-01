import { expect, test, type Page } from "@playwright/test";

const shot = (page: Page, name: string) => page.screenshot({ path: `tests/e2e/.screens/${name}-${test.info().project.name}.png`, fullPage: true });

async function noSideScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "horizontal page overflow (px)").toBeLessThanOrEqual(1);
}

test("operations shows the morning summary and opens a shipment", async ({ page }) => {
  await page.goto("/", { timeout: 90_000 });
  await expect(page.getByRole("heading", { level: 1, name: /Good (morning|afternoon|evening), Priya/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Next hard cut-off")).toBeVisible();
  await expect(page.getByText("tasks done overnight")).toBeVisible();
  await page.getByRole("tab", { name: /At sea/ }).click();
  await expect(page.locator("a:visible", { hasText: "EXP-0402" })).toBeVisible();
  await noSideScroll(page);
  await shot(page, "operations");
});

test("operations views: search, board moves with guards, timeline", async ({ page, isMobile }) => {
  await page.goto("/", { timeout: 90_000 });
  const table = page.getByRole("region", { name: "Shipments", exact: true });
  const row = (ref: string) => table.locator("a:visible", { hasText: ref });
  await expect(row("EXP-0418")).toBeVisible({ timeout: 30_000 });
  const layout = page.getByRole("tablist", { name: "Layout" });
  await expect(layout.getByRole("tab")).toHaveText(["List", "Board", "Timeline"]);

  // ⌘F jumps to the search, which filters the table
  await page.keyboard.press("ControlOrMeta+f");
  const search = page.getByRole("searchbox", { name: "Search shipments" });
  await expect(search).toBeFocused();
  await page.keyboard.type("busan");
  await expect(row("EXP-0409")).toBeVisible();
  await expect(row("EXP-0418")).toHaveCount(0);
  await search.press("Escape");
  await expect(row("EXP-0418")).toBeVisible();

  await layout.getByRole("tab", { name: "Board" }).click();
  const board = page.getByRole("region", { name: "Shipments board" });
  await expect(board.getByRole("group", { name: "Booking, 1" })).toBeAttached({ timeout: 30_000 });
  await noSideScroll(page);
  await shot(page, "operations-board");

  // booking → docs is allowed
  await board.getByRole("link", { name: /EXP-0421/ }).focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Space");
  await expect(board.getByRole("group", { name: /^Docs, 3/ })).toBeAttached();
  await expect(board.getByRole("group", { name: "Booking, 0" })).toBeAttached();

  // customs → at sea is held by the BL mismatch
  await board.getByRole("link", { name: /EXP-0409/ }).focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Space");
  await expect(page.getByText(/Resolve it in Document review/).first()).toBeAttached();
  await expect(board.getByRole("group", { name: /^Customs, 1/ })).toBeAttached();

  await layout.getByRole("tab", { name: "Timeline" }).click();
  const timeline = page.getByRole("region", { name: "Shipments timeline" });
  await expect(timeline).toBeVisible();
  await expect(timeline.locator("a:visible", { hasText: "EXP-0418" })).toBeVisible();
  await noSideScroll(page);
  await shot(page, "operations-timeline");

  // the list shows the stage the shipment was moved to
  await layout.getByRole("tab", { name: "List" }).click();
  await expect(row("EXP-0421")).toContainText("Docs");
  if (!isMobile) await expect(row("EXP-0421")).toContainText("Booking confirmation");
});
