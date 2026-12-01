import { expect as baseExpect, test } from "@playwright/test";

// The shared dev server renders slowly while other screens compile; give soft navigations room.
const expect = baseExpect.configure({ timeout: 20_000 });
test.describe.configure({ timeout: 120_000 });

const shot = (name: string) => `tests/e2e/.screens/${name}-${test.info().project.name}.png`;

test("inbox lists threads, opens one and drafts a reply for approval", async ({ page }) => {
  const phone = test.info().project.name === "phone";
  await page.goto("/inbox");
  await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeAttached();
  await expect(page.locator("a:visible", { hasText: "PO 4500-2231 · ethyl acetate for January" })).toBeVisible();
  if (!phone) {
    // first thread opens by default on desktop
    await expect(page.getByText("Purchase order recognised.")).toBeVisible();
    await expect(page.getByRole("complementary", { name: "Context" })).toBeVisible();
  } else {
    await expect(page.getByText("Purchase order recognised.")).toBeHidden();
  }
  await page.screenshot({ path: shot("inbox"), fullPage: true });

  await page.locator("a:visible", { hasText: "RE: EXP-0409 BL draft v2" }).click();
  await expect(page).toHaveURL(/thread=th-bl-0409/);
  await expect(page.getByText("BL draft v2 filed and checked.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Review findings" })).toHaveAttribute("href", "/documents/doc-bl-0409");
  if (phone) await expect(page.getByRole("link", { name: "All messages" })).toBeVisible();

  await page.getByRole("textbox", { name: "Reply" }).fill("ask for v3 with the consignee corrected");
  await page.getByRole("button", { name: "Draft reply" }).click();
  await expect(page.getByText("Reply ready for approval")).toBeVisible();
  await expect(page.getByText("Draft reply · not sent")).toBeVisible();
  await expect(page.getByText("Ask for v3 with the consignee corrected.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Review in Approvals" })).toHaveAttribute("href", "/approvals");
  await page.screenshot({ path: shot("inbox-thread"), fullPage: true });

  if (phone) {
    await page.getByRole("link", { name: "All messages" }).click();
    await expect(page.locator("a:visible", { hasText: "RE: EXP-0409 BL draft v2" })).toBeVisible();
  }
});

test("inbox filters by channel", async ({ page }) => {
  await page.goto("/inbox");
  await page.getByRole("tab", { name: "WhatsApp" }).click();
  await expect(page.locator("a:visible", { hasText: "Will submit DG declaration by 6 pm today" })).toBeVisible();
  await expect(page.locator("a:visible", { hasText: "Booking confirmation 26MUN-118204" })).toHaveCount(0);
});

test("a held lookalike-domain email is shown as a risk and can be marked as fraud", async ({ page }) => {
  await page.goto("/inbox?thread=th-bank-0384");
  await expect(page.getByText("Held · possible payment fraud")).toBeVisible();
  await expect(page.getByText("Lookalike domain", { exact: true })).toBeVisible();
  await expect(page.getByText(/accounts@jeddah-homedecor\.co/)).toBeVisible();
  await expect(page.getByText("Replies are off for held messages.", { exact: false })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Reply" })).toHaveCount(0);
  await page.screenshot({ path: shot("inbox-held"), fullPage: true });

  await page.getByRole("button", { name: "Call buyer to verify" }).click();
  await expect(page.getByRole("dialog", { name: "Call the buyer to verify" })).toBeVisible();
  await expect(page.getByText("+966 12 555 0148")).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();

  await page.getByRole("button", { name: "Mark as fraud" }).click();
  await expect(page.getByText(/Marked as fraud at/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark as fraud" })).toHaveCount(0);
});

test("a new order thread can be linked to an order", async ({ page }) => {
  await page.goto("/inbox?thread=th-po-4500-2231");
  await expect(page.getByText("New shipment draft").first()).toBeVisible();
  await page.getByRole("button", { name: "Link to…" }).click();
  const dialog = page.getByRole("dialog", { name: "Link to a shipment or order" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("textbox").fill("4500");
  await dialog.getByRole("button", { name: /PO 4500-2231/ }).click();
  await expect(page.getByText("Linked to PO 4500-2231")).toBeVisible();
  await expect(page.getByRole("button", { name: "Change link" })).toBeVisible();
});
