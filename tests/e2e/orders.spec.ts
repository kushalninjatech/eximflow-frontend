import { expect, test } from "@playwright/test";

const shot = (name: string) => `tests/e2e/.screens/${name}-${test.info().project.name}.png`;

test("orders board opens a requirement and drafts a quotation for approval", async ({ page }) => {
  await page.goto("/orders");
  await expect(page.getByRole("heading", { level: 1, name: "Orders" })).toBeAttached();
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
