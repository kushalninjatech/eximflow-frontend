import { expect as baseExpect, test } from "@playwright/test";

// The shared dev server renders slowly while other screens compile; give soft navigations room.
const expect = baseExpect.configure({ timeout: 20_000 });
test.describe.configure({ timeout: 120_000 });

const shot = (name: string) => `tests/e2e/.screens/${name}-${test.info().project.name}.png`;

test("purser opens the latest conversation and approves its drafts", async ({ page }) => {
  await page.goto("/purser");
  await expect(page.getByRole("heading", { level: 1, name: "Purser" })).toBeVisible();
  await expect(page.getByText("What could miss the vessel this week?")).toBeVisible();
  await expect(page.getByText("Two shipments are at risk of missing their vessel.")).toBeVisible();
  await expect(page.getByRole("link", { name: /EXP-0418 · Rhein Chemie · Hapag-Lloyd/ })).toHaveAttribute("href", "/shipments/EXP-0418");
  await expect(page.getByText("Done as drafts.", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "Review drafts" })).toHaveAttribute("href", "/approvals");
  await page.screenshot({ path: shot("purser"), fullPage: true });

  await page.getByRole("button", { name: "Approve both & send" }).click();
  await expect(page.getByText("Sent to BlueWave Logistics and Rhein Chemie · follow-up set for 18:15")).toBeVisible();
});

test("a suggested prompt streams an answer with sources", async ({ page }) => {
  await page.goto("/purser");
  await expect(page.getByText("Two shipments are at risk of missing their vessel.")).toBeVisible();
  await page.getByRole("button", { name: "Which payments are overdue?" }).click();
  await expect(page.getByRole("button", { name: "Stop answer" })).toBeVisible();
  await expect(page.getByRole("link", { name: "INV/26-27/0355" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Send", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Payments · overdue invoices" })).toHaveAttribute("href", "/payments");
  await page.screenshot({ path: shot("purser-answer"), fullPage: true });
});

test("?q= from the command palette asks once in a new conversation", async ({ page }) => {
  await page.goto(`/purser?q=${encodeURIComponent("Why was EXP-0377 delayed?")}`);
  await expect(page).toHaveURL(/\/purser\?c=conv-new-/);
  await expect(page.getByText("sailed 5 days later than planned", { exact: false })).toBeVisible({ timeout: 15_000 });
  // asked exactly once: one question bubble in the chat
  await expect(page.getByRole("region", { name: "Chat" }).getByText("Why was EXP-0377 delayed?", { exact: true })).toHaveCount(1);
});

test("composer: Enter sends, Shift+Enter adds a line, Stop keeps the partial answer", async ({ page }) => {
  await page.goto("/purser?c=new");
  await expect(page.getByRole("heading", { name: "Ask Purser" })).toBeVisible();
  const box = page.getByRole("textbox", { name: "Message Purser" });
  await box.fill("line one");
  await box.press("Shift+Enter");
  await box.pressSequentially("line two");
  await expect(box).toHaveValue("line one\nline two");

  await box.fill("Who is our slowest supplier on documents?");
  await box.press("Enter");
  await expect(box).toHaveValue("");
  await expect(page.getByText("To answer it I would look up", { exact: false })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("link", { name: "Parties" }).last()).toBeVisible();
  // the answer is done once Stop turns back into Send (Enter is ignored while streaming)
  await expect(page.getByRole("button", { name: "Stop answer" })).toHaveCount(0);

  await box.fill("Compare forwarder quotes");
  await box.press("Enter");
  await page.getByRole("button", { name: "Stop answer" }).click();
  await expect(page.getByText("Stopped. Ask again to get the full answer.")).toBeVisible();
  await page.screenshot({ path: shot("purser-new"), fullPage: true });
});

test("conversation history switches conversations", async ({ page }) => {
  const phone = test.info().project.name === "phone";
  await page.goto("/purser");
  if (phone) await page.getByRole("button", { name: "Conversations" }).click();
  await page.locator("a:visible", { hasText: "Compare forwarder quotes" }).click();
  await expect(page).toHaveURL(/c=conv-quotes/);
  await expect(page.getByText("Line B has the lowest landed cost", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "Review in Approvals" })).toBeVisible();
});

test("conversation history searches titles and content", async ({ page }) => {
  const phone = test.info().project.name === "phone";
  await page.goto("/purser");
  if (phone) await page.getByRole("button", { name: "Conversations" }).click();
  else await expect(page.locator("a:visible", { hasText: "Compare forwarder quotes" })).toBeVisible({ timeout: 60_000 });
  const search = page.getByRole("searchbox", { name: "Search conversations" }).locator("visible=true");
  if (!phone) {
    await page.keyboard.press("ControlOrMeta+f");
    await expect(search).toBeFocused();
  }
  await search.fill("northern star");
  const hit = page.locator("a:visible", { hasText: "What could miss the vessel?" });
  await expect(hit).toBeVisible();
  await expect(hit).toContainText(/Northern Star/i);
  await expect(page.locator("a:visible", { hasText: "Compare forwarder quotes" })).toHaveCount(0);
  await page.screenshot({ path: shot("purser-search"), fullPage: true });
  await search.fill("price list");
  await expect(page.locator("a:visible", { hasText: "Draft January price list" })).toBeVisible();
  await search.fill("nothing like this");
  await expect(page.getByText("No conversations match").locator("visible=true")).toBeVisible();
});
