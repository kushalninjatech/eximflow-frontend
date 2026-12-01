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
