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

test("inbox views: board moves threads by status, refuses unsafe drops, timeline, calendar and ⌘F", async ({ page, isMobile }) => {
  await page.goto("/inbox");
  await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeAttached({ timeout: 60_000 });
  await page.getByRole("tab", { name: "Board" }).click();
  const board = page.getByRole("region", { name: "Threads by status" });
  await expect(board.getByRole("group", { name: "Needs action, 3" })).toBeAttached();
  await expect(board.getByRole("group", { name: "Waiting on them, 2" })).toBeAttached();
  await expect(board.getByRole("group", { name: "Done, 1" })).toBeAttached();
  await page.screenshot({ path: shot("inbox-board"), fullPage: true });

  const card = (subject: string) => board.getByRole("link", { name: new RegExp(subject) });
  const drag = async (subject: string, col: string, steps: number, expectTarget?: (target: import("@playwright/test").Locator) => Promise<void>) => {
    if (isMobile) {
      await card(subject).focus();
      await page.keyboard.press("Space");
      for (let i = 0; i < steps; i++) await page.keyboard.press("ArrowRight");
      await page.keyboard.press("Space");
      return;
    }
    const from = (await card(subject).boundingBox())!;
    const target = board.locator(`[data-board-col="${col}"]`);
    const to = (await target.boundingBox())!;
    const x0 = from.x + from.width / 2;
    const y0 = from.y + 20;
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) await page.mouse.move(x0 + ((to.x + to.width / 2 - x0) * i) / 12, y0 + ((to.y + 60 - y0) * i) / 12);
    if (expectTarget) await expectTarget(target);
    await page.mouse.up();
  };

  // BL thread → Done (PATCH /inbox/threads/{id} via the mock)
  await drag("RE: EXP-0409 BL draft v2", "done", 2, (t) => expect(t).toHaveClass(/outline-action/));
  await expect(board.getByRole("group", { name: "Done, 2" })).toBeAttached();
  await expect(board.getByRole("group", { name: "Done, 2" }).getByRole("link", { name: /RE: EXP-0409 BL draft v2/ })).toBeAttached();
  await expect(board.getByRole("group", { name: "Needs action, 2" })).toBeAttached();

  // the held phishing email can't be closed until it's marked as fraud or verified
  const held = "Held as possible fraud — mark it as fraud or verify the sender before closing it";
  await drag("Updated bank details for remittance", "done", 2, (t) => expect(t.getByText(held)).toBeVisible());
  await expect(page.getByText(held).first()).toBeAttached();
  await expect(board.getByRole("group", { name: /^Needs action/ }).getByRole("link", { name: /Updated bank details/ })).toBeAttached();

  // nothing was sent on the new PO yet, so it can't wait on the buyer
  await drag("PO 4500-2231 · ethyl acetate for January", "waiting", 1);
  await expect(page.getByText("Nothing has been sent yet — draft a reply first").first()).toBeAttached();
  await expect(board.getByRole("group", { name: /^Needs action/ }).getByRole("link", { name: /PO 4500-2231/ })).toBeAttached();
  await page.screenshot({ path: shot("inbox-board-moved"), fullPage: true });

  // ⌘F focuses the page search and filters the board
  await page.keyboard.press("ControlOrMeta+f");
  const search = page.getByRole("searchbox", { name: "Search threads" });
  await expect(search).toBeFocused();
  await search.fill("bluewave");
  await expect(card("Will submit DG declaration")).toBeAttached();
  await expect(card("Booking confirmation 26MUN-118204")).toHaveCount(0);

  // the channel grouping is read-only
  await page.getByRole("tab", { name: "Channel" }).click();
  await expect(page.getByText("A thread stays on the channel it arrived on. Group by status to move threads.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Threads by channel" }).getByRole("group", { name: "WhatsApp, 1" })).toBeAttached();
  await page.getByRole("tab", { name: "Status" }).click();

  await page.getByRole("tab", { name: "Timeline" }).click();
  const timeline = page.getByRole("region", { name: "Threads over time" });
  await expect(timeline).toBeVisible();
  await expect(timeline.getByRole("link", { name: /Ravi · BlueWave · Will submit DG declaration/ }).first()).toBeAttached();
  await expect(timeline.getByRole("link", { name: /CMA CGM/ })).toHaveCount(0);
  await search.fill("");
  await expect(timeline.getByRole("link", { name: /CMA CGM/ }).first()).toBeAttached();
  await page.screenshot({ path: shot("inbox-timeline"), fullPage: true });

  await page.getByRole("tab", { name: "Calendar" }).click();
  const cal = page.getByRole("region", { name: "Messages and follow-ups" });
  await expect(cal).toBeVisible();
  await expect(cal.getByText(/Follow up · Ravi · BlueWave/).first()).toBeAttached();
  await page.screenshot({ path: shot("inbox-calendar"), fullPage: true });

  // an event opens the thread in the List view
  await cal.getByRole("link", { name: /Rhein Chemie Handel GmbH: PO 4500-2231/ }).first().click();
  await expect(page).toHaveURL(/thread=th-po-4500-2231/);
  await expect(page.getByText("Purchase order recognised.")).toBeVisible();
  if (isMobile) await expect(page.getByRole("link", { name: "All messages" })).toBeVisible();
  else await expect(page.getByRole("tab", { name: "List" })).toHaveAttribute("aria-selected", "true");

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
