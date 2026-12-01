import { expect, test } from "@playwright/test";

const shot = (name: string) => `tests/e2e/.screens/${name}-${test.info().project.name}.png`;

test("documents index lists documents and opens the BL draft review", async ({ page }) => {
  await page.goto("/documents", { timeout: 90_000 });
  await expect(page.getByRole("heading", { level: 1, name: "Documents" })).toBeVisible({ timeout: 30_000 });
  const bl = page.locator("a:visible", { hasText: "BL draft v2" });
  await expect(bl).toBeVisible();
  await expect(page.locator(":visible", { hasText: /^2 blocking · 1 check$/ }).first()).toBeVisible();
  await expect(page.locator("a:visible", { hasText: "Packing list" })).toBeVisible();
  await page.screenshot({ path: shot("documents"), fullPage: true });

  await page.getByRole("tab", { name: "Checked" }).click();
  await expect(page.locator("a:visible", { hasText: "BL draft v2" })).toHaveCount(0);
  await expect(page.locator("a:visible", { hasText: "Certificate of origin" })).toBeVisible();

  await page.getByRole("tab", { name: "All" }).click();
  await page.locator("a:visible", { hasText: "BL draft v2" }).click();
  await expect(page).toHaveURL(/\/documents\/doc-bl-0409$/);
  await expect(page.getByRole("heading", { level: 1, name: "3 findings need a decision" })).toBeVisible();
});

test("documents index: ⌘F searches every view", async ({ page }) => {
  await page.goto("/documents", { timeout: 90_000 });
  await expect(page.locator("a:visible", { hasText: "BL draft v2" })).toBeVisible({ timeout: 30_000 });
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("ControlOrMeta+f");
  const search = page.getByRole("searchbox", { name: "Search documents" });
  await expect(search).toBeFocused();
  await page.keyboard.type("EXP-0415");
  await expect(page.locator("a:visible", { hasText: "Packing list" })).toBeVisible();
  await expect(page.locator("a:visible", { hasText: "BL draft v2" })).toHaveCount(0);

  // the same filtered set on the board, timeline and calendar
  await page.getByRole("tab", { name: "Board" }).click();
  const board = page.getByRole("region", { name: "Documents board" });
  await expect(board.getByRole("link", { name: /Packing list/ })).toBeVisible();
  await expect(board.getByRole("link", { name: /BL draft v2/ })).toHaveCount(0);
  await page.getByRole("tab", { name: "Timeline" }).click();
  const timeline = page.getByRole("region", { name: "Documents timeline" });
  await expect(timeline).toContainText("Packing list");
  await expect(timeline).not.toContainText("BL draft v2");
  await page.getByRole("tab", { name: "Calendar" }).click();
  const calendar = page.getByRole("region", { name: "Documents calendar" });
  await expect(calendar).toContainText("SI cut-off · EXP-0415");
  await expect(calendar).not.toContainText("EXP-0409");

  await search.fill("no such document");
  await expect(page.getByText("No documents match")).toBeVisible();
});

test("documents board: views render, a refused move says why, reopening a checked document works", async ({ page }, info) => {
  await page.goto("/documents", { timeout: 90_000 });
  await expect(page.locator("a:visible", { hasText: "BL draft v2" })).toBeVisible({ timeout: 30_000 });

  await page.getByRole("tab", { name: "Timeline" }).click();
  const timeline = page.getByRole("region", { name: "Documents timeline" });
  await expect(timeline).toContainText("BL draft v2");
  await page.screenshot({ path: shot("documents-timeline"), fullPage: true });

  await page.getByRole("tab", { name: "Calendar" }).click();
  await expect(page.getByRole("region", { name: "Documents calendar" })).toContainText("SI cut-off · EXP-0409");
  await page.screenshot({ path: shot("documents-calendar"), fullPage: true });

  await page.getByRole("tab", { name: "Board" }).click();
  const board = page.getByRole("region", { name: "Documents board" });
  const col = (name: string) => board.getByRole("group", { name: new RegExp(`^${name}, `) });
  await expect(col("Needs review")).toHaveAccessibleName("Needs review, 2");
  await page.screenshot({ path: shot("documents-board"), fullPage: true });

  const bl = col("Needs review").getByRole("link", { name: /BL draft v2/ });
  const pl = col("Checked").getByRole("link", { name: /Packing list/ });

  if (info.project.name === "desktop") {
    const drag = async (card: typeof bl, target: typeof bl) => {
      await card.scrollIntoViewIfNeeded();
      const a = (await card.boundingBox())!;
      const b = (await target.boundingBox())!;
      await page.mouse.move(a.x + 30, a.y + 20);
      await page.mouse.down();
      await page.mouse.move(a.x + 40, a.y + 26, { steps: 4 });
      await page.mouse.move(b.x + 80, b.y + 60, { steps: 12 });
      await page.mouse.move(b.x + 90, b.y + 64, { steps: 3 });
      await page.mouse.up();
    };
    // undecided findings: refused with the reason, the card stays
    await drag(bl, col("Checked"));
    await expect(page.getByRole("status").filter({ hasText: "Decide the 2 blocking findings first" })).toBeVisible();
    await expect(col("Needs review").getByRole("link", { name: /BL draft v2/ })).toBeVisible();
    // reopen a checked document
    await drag(pl, col("Needs review"));
  } else {
    // phone: the board's keyboard path (Space, arrows, Space) is the same move
    await bl.focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Space");
    await expect(page.getByRole("status").filter({ hasText: "Decide the 2 blocking findings first" })).toBeVisible();
    await expect(col("Needs review").getByRole("link", { name: /BL draft v2/ })).toBeVisible();
    await pl.focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Space");
  }
  await expect(col("Needs review").getByRole("link", { name: /Packing list/ })).toBeVisible();
  await expect(col("Checked")).toHaveAccessibleName("Checked, 1");
  await expect(page.getByText("5 documents · 3 need review")).toHaveCount(1);

  // the grouping by shipment is fixed
  await page.getByRole("tab", { name: "By shipment" }).click();
  await expect(board).toContainText("A document belongs to the shipment it was sent for");
  await expect(board.getByRole("group", { name: /^EXP-0415 · .*, 2$/ })).toBeVisible();

  // the chosen view is kept
  await page.reload();
  await expect(page.getByRole("tab", { name: "Board", selected: true })).toBeVisible({ timeout: 30_000 });

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("document review: decide every finding, then send the correction request for approval", async ({ page }) => {
  await page.goto("/documents/doc-bl-0409");
  await expect(page.getByRole("heading", { level: 1, name: "3 findings need a decision" })).toBeVisible();
  await expect(page.getByText("17 fields extracted")).toBeVisible();
  await expect(page.getByText("0 of 3 resolved")).toBeVisible();
  await expect(page.getByRole("link", { name: "Close review" })).toHaveAttribute("href", "/shipments/EXP-0409");
  for (const t of ["Consignee name incomplete", "HS code differs from invoice", "Notify party not as instructed"]) {
    await expect(page.getByRole("heading", { level: 2, name: t })).toBeVisible();
  }
  await expect(page.getByText("Decide on 3 more findings to send")).toBeVisible();
  const send = page.getByRole("button", { name: /Send correction request to forwarder/ });
  await expect(send).toBeDisabled();

  // zoom really scales the paper
  const paper = page.getByRole("document", { name: /BL draft v2/ });
  const before = (await paper.boundingBox())!.height;
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(page.getByText("125%")).toBeVisible();
  await expect.poll(async () => (await paper.boundingBox())!.height).toBeGreaterThan(before * 1.15);
  await page.getByRole("button", { name: "Zoom out" }).click();

  await page.screenshot({ path: shot("documents-doc-bl-0409"), fullPage: true });

  const cards = page.locator("article");
  await cards.nth(0).getByRole("button", { name: "Add to correction request" }).click();
  await expect(cards.nth(0).getByText("Added to correction request")).toBeVisible();
  await cards.nth(1).getByRole("button", { name: "Add to correction request" }).click();
  await expect(page.getByText("2 of 3 resolved")).toBeVisible();

  // keyboard: J moves to the next finding, A accepts it as is
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("j");
  await page.keyboard.press("j");
  await page.keyboard.press("a");
  await expect(cards.nth(2).getByText("Accepted as is")).toBeVisible();
  await expect(page.getByText("3 of 3 resolved")).toBeVisible();
  await expect(send).toBeEnabled();

  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(page).toHaveURL(/\/approvals\?id=apr-bl-0409-r\d+/);
  await expect(page.getByRole("heading", { level: 2, name: "Request 2 corrections" })).toBeVisible();
  await expect(page.getByText("HS code: 5205.23 (not 5205.24)")).toBeVisible();
  await expect(page.getByText(/1 accepted as is/)).toBeVisible();
});

test("document that fully matches has nothing to decide", async ({ page }) => {
  await page.goto("/documents/doc-pl-0415");
  await expect(page.getByRole("heading", { level: 1, name: "No findings · all 11 fields match" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to EXP-0415" })).toBeVisible();
});

test("unknown document shows not found", async ({ page }) => {
  await page.goto("/documents/doc-nope");
  await expect(page.getByRole("heading", { level: 1, name: "Document not found" })).toBeVisible();
  await expect(page.getByRole("link", { name: "See all documents" })).toBeVisible();
});
