import { expect, test, type Locator, type Page } from "@playwright/test";

const shot = (name: string) => `tests/e2e/.screens/${name}-${test.info().project.name}.png`;

test("parties directory, detail and learned facts", async ({ page, isMobile }) => {
  await page.goto("/parties");
  await expect(page.getByRole("heading", { level: 1, name: "Parties" })).toBeAttached({ timeout: 30_000 });
  const directory = page.getByRole("region", { name: "Directory" });
  await expect(directory).toContainText("Rhein Chemie Handels GmbH");

  if (isMobile) {
    await page.screenshot({ path: shot("parties"), fullPage: true });
    await directory.getByRole("button", { name: /Rhein Chemie/ }).click();
    await expect(page).toHaveURL(/\?id=rhein-chemie/);
    await expect(directory).toBeHidden();
  }

  const detail = page.getByRole("region", { name: "Party detail" });
  await expect(detail.getByRole("heading", { level: 2, name: "Rhein Chemie Handels GmbH" })).toBeVisible();
  await expect(detail.getByRole("definition").first()).toHaveText("DE811204556");
  const learned = detail.getByRole("region", { name: "Learned from your history" });
  await expect(learned).toContainText("2 waiting for you to confirm · only confirmed facts are used");
  await expect(learned.getByText("Not used yet")).toHaveCount(2);
  if (!isMobile) await page.screenshot({ path: shot("parties"), fullPage: true });

  await learned.getByRole("button", { name: /Confirm: Notify party/ }).click();
  await expect(learned).toContainText("1 waiting for you to confirm");
  await expect(detail.getByRole("region", { name: "Document rules" })).toContainText("Learned · confirmed");
  await learned.getByRole("button", { name: /Forget: Usually pays/ }).click();
  await expect(learned).toContainText("All confirmed · used on every draft");
  await expect(learned.getByText("Forgotten", { exact: true })).toBeVisible();
  await expect(learned.getByText("Not used yet")).toHaveCount(0);

  if (isMobile) {
    await page.screenshot({ path: shot("parties-detail"), fullPage: true });
    await detail.getByRole("button", { name: "All parties" }).click();
    await expect(directory).toBeVisible();
  }
});

test("parties type filter, deep link and country-pack identifiers", async ({ page }) => {
  await page.goto("/parties?id=gujarat-solvents");
  const detail = page.getByRole("region", { name: "Party detail" });
  await expect(detail.getByRole("heading", { level: 2, name: "Gujarat Solvents Pvt Ltd" })).toBeVisible();
  const ids = detail.getByRole("definition");
  await expect(detail.getByText("GSTIN", { exact: true })).toBeVisible();
  await expect(ids.first()).toHaveText("24AACCG4421K1Z8");

  await detail.getByRole("button", { name: "Add rule" }).click();
  await detail.getByLabel("New document rule").fill("Lot number on every drum label");
  await detail.getByRole("button", { name: "Save rule" }).click();
  await expect(detail.getByRole("region", { name: "Document rules" })).toContainText("Lot number on every drum label");

  await page.goto("/parties");
  await page.getByRole("group", { name: "Party type" }).getByRole("button", { name: /Carriers/ }).click();
  const directory = page.getByRole("region", { name: "Directory" });
  await expect(directory.getByRole("button")).toHaveCount(2);
  await expect(directory).toContainText("Maersk");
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
  await column.scrollIntoViewIfNeeded();
  await card.scrollIntoViewIfNeeded();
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

test("parties board groups by type and opens a party in a side panel", async ({ page }) => {
  await page.goto("/parties");
  await page.getByRole("tab", { name: "Board" }).click({ timeout: 30_000 });
  const board = page.getByRole("region", { name: "Parties board" });
  await expect(board.getByRole("group", { name: "Customers, 9" })).toBeVisible();
  await page.screenshot({ path: shot("parties-board"), fullPage: true });
  await board.getByRole("button", { name: /BlueWave Logistics/ }).click();
  await expect(page).toHaveURL(/\?id=bluewave-logistics/);
  await expect(page.getByRole("region", { name: "Party detail" }).getByRole("heading", { level: 2, name: "BlueWave Logistics" })).toBeVisible();
  await page.screenshot({ path: shot("parties-board-detail"), fullPage: false });
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByRole("region", { name: "Party detail" })).toBeHidden();
  await expect(board).toBeVisible();
});

test("parties board: drag a forwarder to CHAs; a customer with open work is refused", async ({ page, isMobile }) => {
  await page.goto("/parties");
  await page.getByRole("tab", { name: "Board" }).click({ timeout: 30_000 });
  const board = page.getByRole("region", { name: "Parties board" });
  await expect(board.getByRole("group", { name: "Forwarders, 1" })).toBeVisible();

  await dragTo(page, board.getByRole("button", { name: /BlueWave Logistics/ }), board.getByRole("group", { name: /^CHAs/ }), isMobile, 1);
  await expect(page.getByRole("status").filter({ hasText: "BlueWave Logistics is now listed under CHAs" })).toBeVisible();
  await expect(board.getByRole("group", { name: "CHAs, 2" })).toContainText("BlueWave Logistics");
  await expect(page.getByRole("group", { name: "Party type" }).getByRole("button", { name: /CHAs/ })).toContainText("2");

  await board.getByRole("group", { name: /^Customers/ }).scrollIntoViewIfNeeded();
  await dragTo(page, board.getByRole("button", { name: /Rhein Chemie/ }), board.getByRole("group", { name: /^Suppliers/ }), isMobile, 1);
  await expect(page.getByRole("status").filter({ hasText: "Rhein Chemie Handels GmbH has 3 open orders and shipments as a customer" })).toBeVisible();
  await expect(board.getByRole("group", { name: "Customers, 9" })).toContainText("Rhein Chemie");
});

test("parties timeline and calendar, ⌘F search", async ({ page }) => {
  await page.goto("/parties");
  const directory = page.getByRole("region", { name: "Directory" });
  await expect(directory).toContainText("Rhein Chemie Handels GmbH", { timeout: 30_000 });
  await page.keyboard.press("ControlOrMeta+f");
  const search = page.getByRole("searchbox", { name: "Search parties" });
  await expect(search).toBeFocused();
  await expect(page.getByRole("searchbox")).toHaveCount(1);
  await page.keyboard.type("hamburg");
  await expect(directory.getByRole("button")).toHaveCount(3);

  await page.getByRole("tab", { name: "Timeline" }).click();
  const timeline = page.getByRole("region", { name: "Parties timeline" });
  await expect(timeline).toContainText("Hapag-Lloyd");
  await expect(timeline).not.toContainText("BlueWave Logistics");
  await search.fill("");
  await expect(timeline).toContainText("BlueWave Logistics");
  await page.screenshot({ path: shot("parties-timeline"), fullPage: true });
  await timeline.locator("button:visible", { hasText: "Rhein Chemie Handels GmbH" }).first().click();
  await expect(page).toHaveURL(/\?id=rhein-chemie/);
  await expect(page.getByRole("region", { name: "Party detail" }).getByRole("heading", { level: 2, name: "Rhein Chemie Handels GmbH" })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();

  await page.getByRole("tab", { name: "Calendar" }).click();
  const calendar = page.getByRole("region", { name: "Parties calendar" });
  // Something is always due within the week (follow-ups in hours, facts to confirm in days).
  const event = calendar.locator("button", { hasText: " · " }).first();
  await expect(event).toBeVisible();
  await page.screenshot({ path: shot("parties-calendar"), fullPage: true });
  await event.click();
  await expect(page.getByRole("region", { name: "Party detail" })).toBeVisible();
});
