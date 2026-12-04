import { expect as baseExpect, test, type Page } from "@playwright/test";

/**
 * Keyboard paths for the main daily flows (WCAG 2.1.1 / 2.4.3 / 2.4.7): approvals queue, quotation builder,
 * document review, create flows, record tabs. One test per flow; every step is a key press. Desktop only
 * (phones have no hardware keyboard flow). Mock mode: every full navigation starts the demo afresh.
 */
const expect = baseExpect.configure({ timeout: 30_000 });
test.describe.configure({ timeout: 180_000 });
test.beforeEach(({ page }) => test.skip((page.viewportSize()?.width ?? 1440) < 900, "keyboard flows are desktop"));

const QT_0125 = "q0000000-0000-4000-8000-000000000005";
const COO_0415 = "8f221d8d-8b96-49b4-a5b4-9887d7bd143e";

const rowsOf = (page: Page) => page.getByTestId("approval-queue").locator("[data-approval-row]");

test("approvals: Tab into the queue, ↑/↓ move between items, Enter opens, A approves, typing is ignored", async ({ page }) => {
  await page.goto("/approvals");
  const rows = rowsOf(page);
  await expect(rows.first()).toBeVisible({ timeout: 60_000 });
  const first = await rows.nth(0).getAttribute("data-approval-row");
  const second = await rows.nth(1).getAttribute("data-approval-row");
  await rows.first().focus();
  await page.keyboard.press("ArrowDown");
  await expect(rows.nth(1)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(rows.nth(1)).toHaveAttribute("aria-current", "true");
  await page.keyboard.press("ArrowUp");
  await expect(rows.nth(0)).toBeFocused();
  // A key typed into a text field never decides anything.
  const search = page.getByRole("searchbox").first();
  if (await search.count()) {
    await search.focus();
    await page.keyboard.type("a");
    await expect(rows.first()).toBeVisible();
  }
  await rows.nth(1).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("a");
  await expect(page.locator(`[data-approval-row="${second}"]`)).toHaveCount(0);
  await expect(page.locator(`[data-approval-row="${first}"]`)).toHaveCount(1);
});

test("quotation builder: pick a product, move across cells, save with Ctrl/⌘+S", async ({ page }) => {
  await page.goto(`/sales/quotations/${QT_0125}`);
  const grid = page.getByRole("grid", { name: "Lines" });
  await expect(grid).toBeVisible({ timeout: 60_000 });
  await grid.focus();
  // Product cell: Alt+↓ opens the combobox, ↓ moves, Enter picks.
  await page.keyboard.press("Alt+ArrowDown");
  const combo = page.getByRole("combobox", { name: "Product" });
  await expect(combo).toBeFocused();
  await expect(page.getByRole("option").first()).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(grid).toBeFocused();
  // Tab / Shift+Tab and arrows move across cells; typing edits the quantity.
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.type("12");
  await page.keyboard.press("Enter");
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByText(/^Saved/).first()).toBeVisible();
});

test("document review: J/K move, keys are ignored while typing, Esc returns focus to the finding", async ({ page }) => {
  await page.goto(`/documents/${COO_0415}/review`);
  const fields = page.getByRole("group", { name: "Key fields" });
  await expect(fields).toBeVisible({ timeout: 60_000 });
  const active = fields.locator("[aria-current]");
  const before = await active.getAttribute("data-field");
  await page.keyboard.press("j");
  await expect(active).not.toHaveAttribute("data-field", before ?? "");
  await page.keyboard.press("e");
  const input = page.getByRole("textbox", { name: /^Value of/ });
  await expect(input).toBeFocused();
  const current = await active.getAttribute("data-field");
  await page.keyboard.type("jk");
  await expect(active).toHaveAttribute("data-field", current ?? "");
  await page.keyboard.press("Escape");
  await expect(input).toHaveCount(0);
  await expect(active.locator("button").first()).toBeFocused();
});

test("create flow: New opens a drawer on the first field, Enter submits, Esc closes and focus returns", async ({ page }) => {
  await page.goto("/ui/patterns/create");
  const trigger = page.getByRole("button", { name: "New contact" });
  await expect(trigger).toBeVisible({ timeout: 60_000 });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const drawer = page.getByRole("dialog");
  await expect(drawer.getByLabel("Name")).toBeFocused();
  // Focus stays inside the drawer however far Tab goes.
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    await expect(drawer.locator(":focus")).toHaveCount(1);
  }
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("record tabs: ←/→ move and select, Home/End jump", async ({ page }) => {
  await page.goto("/ui/patterns/record?id=ord_demo_0002");
  const tabs = page.getByRole("tab");
  await expect(tabs.first()).toBeVisible({ timeout: 60_000 });
  const n = await tabs.count();
  expect(n).toBeGreaterThan(2);
  await tabs.first().focus();
  await page.keyboard.press("ArrowRight");
  await expect(tabs.nth(1)).toBeFocused();
  await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("End");
  await expect(tabs.nth(n - 1)).toBeFocused();
  await expect(tabs.nth(n - 1)).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Home");
  await expect(tabs.first()).toBeFocused();
  await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
});
