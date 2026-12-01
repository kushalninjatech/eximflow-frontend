import { expect, test } from "@playwright/test";

test("payments shows receivables, filters by bucket and routes reminders through approval", async ({ page }) => {
  await page.goto("/payments");
  const kpis = page.getByRole("region", { name: "Outstanding" });
  await expect(kpis).toContainText("$1.84M");
  await expect(kpis).toContainText("22 invoices · 9 buyers");
  await expect(page.getByRole("region", { name: "Overdue" })).toContainText("$186K");
  await expect(page.getByRole("region", { name: "Awaiting e-BRC" })).toContainText("3");

  // group sums come from the data in USD equivalent
  const list = page.getByRole("region", { name: "Invoices list" });
  await expect(list.getByRole("button", { name: /Not due 19/ })).toBeVisible();

  // ageing bucket filters the list
  await page.getByRole("region", { name: "Receivables ageing" }).getByRole("button", { name: /Overdue 31–60 days/ }).click();
  await expect(list.getByRole("button", { name: /Casa Nova Revestimentos/ })).toHaveCount(1);
  await expect(list.getByRole("button", { name: /Busan Textile/ })).toHaveCount(0);
  await page.getByRole("region", { name: "Receivables ageing" }).getByRole("button", { name: /Overdue 31–60 days/ }).click();

  // board layout
  await page.getByRole("tab", { name: "Board" }).click();
  await expect(page.getByRole("region", { name: "Invoices board" })).toBeVisible();
  await page.getByRole("tab", { name: "List" }).click();

  // reminders never send directly: approve resolves the approval, toast links to Approvals
  const reminders = page.getByRole("region", { name: "Reminders drafted" });
  await expect(reminders.getByRole("heading", { name: "3 payment reminders ready to send" })).toBeVisible();
  await reminders.getByRole("button", { name: "Approve & send" }).first().click();
  await expect(page.getByRole("status").filter({ hasText: "queued to send" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open Approvals" })).toBeVisible();
  await expect(reminders.getByRole("link", { name: "View in Approvals" })).toHaveAttribute("href", /\/approvals\?id=apr-rem-0371/);
  await expect(reminders.getByRole("heading", { name: "2 payment reminders ready to send" })).toBeVisible();

  // realisation stage names come from the country pack
  const tracker = page.getByRole("region", { name: "Realisation tracker" });
  await expect(tracker).toContainText("Payment → FIRA from bank → e-BRC filed → e-BRC issued by DGFT");
  await tracker.locator("button:visible", { hasText: "File e-BRC" }).first().click();
  const dialog = page.getByRole("dialog", { name: /File e-BRC/ });
  await expect(dialog).toContainText("only when you approve");
  await dialog.getByRole("button", { name: "Approve & file" }).click();
  await expect(tracker).toContainText("Filed just now · waiting on DGFT");

  // incentive claims are drafts
  const incentives = page.getByRole("region", { name: "Incentive claims" });
  await expect(incentives).toContainText("₹4.2L due across 23 shipping bills");
  await expect(incentives).toContainText("Nothing is filed with ICEGATE or DGFT until you approve it");

  // nothing overflows horizontally
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  await page.screenshot({ path: `tests/e2e/.screens/payments-${test.info().project.name}.png`, fullPage: true });
});

test("record a payment from an invoice", async ({ page }) => {
  await page.goto("/payments");
  const list = page.getByRole("region", { name: "Invoices list" });
  await list.getByRole("button", { name: /INV 0391/ }).click();
  const sheet = page.getByRole("dialog").filter({ hasText: "INV/26-27/0391" });
  await expect(sheet).toContainText("$33,400.00");
  await sheet.getByRole("button", { name: "Record payment" }).click();
  const dialog = page.getByRole("dialog", { name: "Record payment" });
  await dialog.getByLabel("Bank reference").fill("SWIFT 77120");
  await dialog.getByRole("button", { name: "Record payment" }).click();
  await expect(page.getByRole("status").filter({ hasText: "INV/26-27/0391 is settled" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Outstanding" })).toContainText("21 invoices");
});

const shot = (name: string) => `tests/e2e/.screens/${name}-${test.info().project.name}.png`;

test("payments: every invoices view renders the same set, and ⌘F searches it", async ({ page }) => {
  await page.goto("/payments");
  const views = page.getByRole("tablist", { name: "Invoices view" });
  const list = page.getByRole("region", { name: "Invoices list" });
  await expect(list.getByRole("button", { name: /INV 0371/ })).toBeVisible({ timeout: 20_000 });

  await page.keyboard.press("ControlOrMeta+f");
  const search = page.getByRole("searchbox", { name: "Search invoices" });
  await expect(search).toBeFocused();
  await search.fill("red sea");
  await expect(list.getByRole("button", { name: /Red Sea Trading/ })).toHaveCount(2);
  await expect(list.getByRole("button", { name: /Rhein Chemie/ })).toHaveCount(0);

  await views.getByRole("tab", { name: "Board" }).click();
  const board = page.getByRole("region", { name: "Invoices board" });
  await expect(board.getByRole("button", { name: /Red Sea Trading/ })).toHaveCount(2);
  await expect(board).toContainText("can’t be changed by dragging");
  await search.fill("");
  await page.screenshot({ path: shot("payments-board"), fullPage: true });

  await views.getByRole("tab", { name: "Timeline" }).click();
  const timeline = page.getByRole("region", { name: "Invoices timeline" });
  await expect(timeline).toContainText("Rhein Chemie");
  await search.fill("busan");
  await expect(timeline).not.toContainText("Rhein Chemie");
  await expect(timeline).toContainText("Busan Textile");
  await search.fill("");
  await page.screenshot({ path: shot("payments-timeline"), fullPage: true });

  await views.getByRole("tab", { name: "Calendar" }).click();
  await expect(page.getByRole("region", { name: "Invoices calendar" })).toBeVisible();
  await page.screenshot({ path: shot("payments-calendar"), fullPage: true });

  // the view is remembered
  await page.reload();
  await expect(page.getByRole("tablist", { name: "Invoices view" }).getByRole("tab", { name: "Calendar" })).toHaveAttribute("aria-selected", "true", { timeout: 20_000 });

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("payments: drag an invoice to Promised to pay asks for the date; Reminded is refused", async ({ page, isMobile }) => {
  await page.goto("/payments");
  await page.getByRole("tablist", { name: "Invoices view" }).getByRole("tab", { name: "Board" }).click();
  await page.getByRole("group", { name: "Group board by" }).getByRole("button", { name: "Status" }).click();
  const col = (key: string) => page.locator(`[data-board-col="${key}"]`);
  const card = (text: string) => page.getByRole("region", { name: "Invoices board" }).getByRole("button", { name: new RegExp(text) });
  await expect(col("open").getByRole("button", { name: /INV 0371/ })).toBeVisible({ timeout: 20_000 });
  // everything above the board has loaded, so nothing shifts under the pointer
  await expect(page.getByRole("region", { name: "Outstanding" })).toContainText("22 invoices");
  await expect(page.getByRole("region", { name: "Realisation tracker" }).first()).toBeVisible();

  const drag = async (text: string, to: string, steps: number, onHover?: () => Promise<void>) => {
    if (isMobile) {
      // touch devices: the keyboard path (Space, arrows, Space) is the same move
      await card(text).focus();
      await page.keyboard.press("Space");
      for (let i = 0; i < steps; i++) await page.keyboard.press("ArrowRight");
      await onHover?.();
      await page.keyboard.press("Space");
      return;
    }
    await card(text).evaluate((el) => el.scrollIntoView({ block: "center" }));
    const a = (await card(text).boundingBox())!;
    const b = (await col(to).boundingBox())!;
    // aim at the part of the target column that is on screen
    const [x0, y0, x1, y1] = [a.x + a.width / 2, a.y + 20, b.x + b.width / 2, Math.min(Math.max(b.y + 18, 150), b.y + b.height - 10)];
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) await page.mouse.move(x0 + ((x1 - x0) * i) / 12, y0 + ((y1 - y0) * i) / 12);
    await onHover?.();
    await page.mouse.up();
  };

  // a promise needs its date before anything is saved
  await drag("INV 0371", "promised", 2);
  const dialog = page.getByRole("dialog", { name: "Promised to pay" });
  await expect(dialog).toContainText("Nothing is sent to the buyer");
  await dialog.getByRole("button", { name: "Save promised date" }).click();
  await expect(col("promised").getByRole("button", { name: /INV 0371/ })).toBeVisible();
  await expect(col("promised").getByRole("button", { name: /INV 0371/ })).toContainText("Promised for");
  await expect(col("open").getByRole("button", { name: /INV 0371/ })).toHaveCount(0);

  // a reminder is only ever sent through Approvals, so a drop on Reminded is refused
  await drag("INV 0377", "reminded", 1, async () => {
    await expect(col("reminded")).toContainText("Reminders are sent from Approvals");
  });
  await expect(page.getByRole("status").filter({ hasText: "Reminders are sent from Approvals" })).toBeVisible();
  await expect(col("open").getByRole("button", { name: /INV 0377/ })).toBeVisible();
  await expect(col("reminded").getByRole("button", { name: /INV 0377/ })).toHaveCount(0);

  // the move is saved: it survives switching views
  await page.getByRole("tablist", { name: "Invoices view" }).getByRole("tab", { name: "List" }).click();
  await page.getByRole("tablist", { name: "Invoices view" }).getByRole("tab", { name: "Board" }).click();
  await expect(col("promised").getByRole("button", { name: /INV 0371/ })).toBeVisible();
  await page.screenshot({ path: shot("payments-board-status"), fullPage: true });
});
