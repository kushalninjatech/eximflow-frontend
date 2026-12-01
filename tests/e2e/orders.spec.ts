import { expect, test, type Locator, type Page } from "@playwright/test";

const shot = (name: string) => `tests/e2e/.screens/${name}-${test.info().project.name}.png`;

test("orders board opens a requirement and drafts a quotation for approval", async ({ page }) => {
  await page.goto("/orders");
  await expect(page.getByRole("heading", { level: 1, name: "Orders" })).toBeAttached({ timeout: 30_000 });
  await expect(page.getByLabel("Open requirements")).toContainText("3");
  await expect(page.getByLabel("Quotes out")).toContainText("$236K");

  const board = page.getByRole("region", { name: "Orders board" });
  await expect(board.getByRole("group", { name: "Requirements, 3" })).toContainText("~$197K");
  await page.screenshot({ path: shot("orders"), fullPage: true });

  await board.locator("button:visible", { hasText: "RFQ-0231" }).click();
  await expect(page).toHaveURL(/\?id=ord-rfq-0231/);
  const panel = page.getByRole("complementary", { name: "Order details" });
  await expect(panel.getByRole("heading", { name: "AI analysis" })).toBeVisible();
  await expect(panel).toContainText("Please quote for Paracetamol API");
  await expect(panel).toContainText("96% confident");
  await expect(panel).toContainText("1 gap surfaced");
  await expect(panel).toContainText("$98,258");

  await panel.getByRole("button", { name: /Grade/ }).click();
  await expect(panel).toContainText("“EP 10.0 grade”");
  await page.screenshot({ path: shot("orders-panel"), fullPage: false });

  await panel.getByRole("button", { name: "Create quotation QT-26-118" }).click();
  await expect(panel.getByText("✓ Quotation QT-26-118 drafted · waiting in Approvals")).toBeVisible();
  await expect(panel.getByRole("link", { name: "Review in Approvals →" })).toHaveAttribute("href", "/approvals");
  await expect(page.getByRole("status").filter({ hasText: "Quotation QT-26-118 drafted" })).toBeVisible();

  await panel.getByRole("button", { name: "Close" }).click();
  await expect(panel).toBeHidden();
  await expect(board.getByRole("group", { name: "Requirements, 2" })).toBeVisible();
  await expect(board.getByRole("group", { name: "Quotation sent, 4" })).toContainText("QT-26-118");
  await expect(page.getByLabel("Open requirements")).toContainText("2");
});

test("orders list layout, grouping and filters", async ({ page }) => {
  await page.goto("/orders");
  await page.getByRole("tab", { name: "List" }).click();
  const list = page.getByRole("region", { name: "Orders list" });
  await expect(list.getByRole("button", { name: /Quotation sent\s*3/ })).toBeVisible();

  await page.getByRole("button", { name: "Display options" }).click();
  await page.getByRole("group", { name: "Group by" }).getByRole("button", { name: "Channel" }).click();
  await expect(list.getByRole("button", { name: /WhatsApp\s*2/ })).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Filter" }).click();
  await page.getByRole("group", { name: "Next step" }).getByRole("button", { name: "Needs you" }).click();
  await page.keyboard.press("Escape");
  await expect(list.locator("li:visible button")).toHaveCount(5);

  await page.screenshot({ path: shot("orders-list"), fullPage: true });
  const emailGroup = list.getByRole("button", { name: /Email\s*4/ });
  await emailGroup.click();
  await expect(emailGroup).toHaveAttribute("aria-expanded", "false");
  await expect(list.locator("li:visible button")).toHaveCount(1);
  await emailGroup.click();

  await list.locator("li:visible button", { hasText: "Rhein Chemie" }).click();
  const panel = page.getByRole("complementary", { name: "Order details" });
  await expect(panel.getByRole("heading", { name: "Order summary" })).toBeVisible();
  await panel.getByRole("button", { name: "Review and send PI" }).click();
  await expect(panel).toContainText("Proforma invoice PI/26-27/089 drafted · waiting in Approvals");
});

test("orders deep link opens the panel", async ({ page }) => {
  await page.goto("/orders?id=ord-rfq-0229");
  const panel = page.getByRole("complementary", { name: "Order details" });
  await expect(panel).toContainText("FL-2207_revC.pdf");
  await expect(panel).toContainText("Bore tolerance on 6″ unclear");
  await panel.getByRole("button", { name: "Next order" }).click();
  await expect(page).toHaveURL(/\?id=ord-rfq-0219/);
});

/** Drag with the mouse in small steps (the board starts a drag after 5px); on phones use the keyboard path. */
async function dragTo(page: Page, card: Locator, column: Locator, isMobile: boolean, steps: number) {
  if (isMobile) {
    await card.focus();
    await page.keyboard.press("Space");
    for (let i = 0; i < Math.abs(steps); i++) await page.keyboard.press(steps > 0 ? "ArrowRight" : "ArrowLeft");
    await page.keyboard.press("Space");
    return;
  }
  const a = (await card.boundingBox())!;
  const b = (await column.boundingBox())!;
  const vw = page.viewportSize()!.width;
  const [x0, y0] = [a.x + a.width / 2, a.y + 16];
  const [x1, y1] = [Math.min(b.x + b.width / 2, vw - 90), b.y + 60];
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(x0 + ((x1 - x0) * i) / 12, y0 + ((y1 - y0) * i) / 12);
  await page.mouse.up();
}

test("orders board: dragging a requirement to Quotation sent drafts it for Approvals; going back is refused", async ({ page, isMobile }) => {
  await page.goto("/orders");
  const board = page.getByRole("region", { name: "Orders board" });
  await expect(board.getByRole("group", { name: "Requirements, 3" })).toBeVisible({ timeout: 30_000 });
  await expect(board.getByRole("group", { name: "PI issued, 1" })).toBeAttached();

  await dragTo(page, board.getByRole("button", { name: /RFQ-0231/ }), board.getByRole("group", { name: /^Quotation sent/ }), isMobile, 1);
  await expect(page.getByRole("status").filter({ hasText: "Quotation QT-26-118 drafted · waiting in Approvals" })).toBeVisible();
  await expect(board.getByRole("group", { name: "Quotation sent, 4" })).toContainText("QT-26-118");
  await expect(board.getByRole("group", { name: "Requirements, 2" })).toBeVisible();

  await dragTo(page, board.getByRole("button", { name: /QT-26-114/ }), board.getByRole("group", { name: /^Requirements/ }), isMobile, -1);
  await expect(page.getByRole("status").filter({ hasText: "Orders only move forward. Open QT-26-114 to draft a revision instead." })).toBeVisible();
  await expect(board.getByRole("group", { name: /^Quotation sent/ })).toContainText("QT-26-114");
  await page.screenshot({ path: shot("orders-board-dnd"), fullPage: false });
});

test("orders timeline and calendar open the same panel", async ({ page }) => {
  await page.goto("/orders");
  await expect(page.getByRole("region", { name: "Orders board" })).toBeVisible({ timeout: 30_000 });

  await page.getByRole("tab", { name: "Timeline" }).click();
  const timeline = page.getByRole("region", { name: "Orders timeline" });
  await expect(timeline).toContainText("Veldhuis Pharma BV");
  await expect(timeline).toContainText("PI/26-27/088 · PI issued");
  await page.screenshot({ path: shot("orders-timeline"), fullPage: true });
  await timeline.locator("button:visible", { hasText: "Scheldt Chemicals NV" }).first().click();
  await expect(page).toHaveURL(/\?id=ord-rfq-0198/);
  const panel = page.getByRole("complementary", { name: "Order details" });
  await expect(panel).toContainText("Remind buyer about advance");
  await panel.getByRole("button", { name: "Close" }).click();

  await page.getByRole("tab", { name: "Calendar" }).click();
  const calendar = page.getByRole("region", { name: "Orders calendar" });
  await expect(calendar.getByRole("button", { name: /Follow up ·/ }).first()).toBeVisible();
  await page.screenshot({ path: shot("orders-calendar"), fullPage: true });
  await calendar.getByRole("button", { name: /Follow up ·/ }).first().click();
  await expect(panel).toBeVisible();

  // The view is saved: a reload comes back to the calendar.
  await page.reload();
  await expect(page.getByRole("tab", { name: "Calendar" })).toHaveAttribute("aria-selected", "true", { timeout: 30_000 });
});

test("⌘F focuses the orders search and filters every view", async ({ page }) => {
  await page.goto("/orders");
  const board = page.getByRole("region", { name: "Orders board" });
  await expect(board.getByRole("group", { name: "Requirements, 3" })).toBeVisible({ timeout: 30_000 });
  await page.keyboard.press("ControlOrMeta+f");
  const search = page.getByRole("searchbox", { name: "Search orders" });
  await expect(search).toBeFocused();
  await page.keyboard.type("cumin");
  await expect(board.getByRole("button", { name: /RFQ-0232/ })).toBeVisible();
  await expect(board.getByRole("button", { name: /RFQ-0231/ })).toHaveCount(0);
  await page.getByRole("tab", { name: "Timeline" }).click();
  await expect(page.getByRole("region", { name: "Orders timeline" })).toContainText("Al Noor Foodstuff LLC");
  await expect(page.getByRole("region", { name: "Orders timeline" })).not.toContainText("Veldhuis Pharma BV");
});
