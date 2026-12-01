import { expect, test } from "@playwright/test";

const shot = (name: string) => `tests/e2e/.screens/${name}-${test.info().project.name}.png`;

test("documents index lists documents and opens the BL draft review", async ({ page }) => {
  await page.goto("/documents");
  await expect(page.getByRole("heading", { level: 1, name: "Documents" })).toBeVisible();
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
