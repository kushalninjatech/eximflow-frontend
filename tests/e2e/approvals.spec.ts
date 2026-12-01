import { expect, test } from "@playwright/test";

const shot = (name: string) => `tests/e2e/.screens/${name}-${test.info().project.name}.png`;
const queue = (page: import("@playwright/test").Page) => page.getByRole("region", { name: "Queue" });

test("approvals: queue + detail; approve sends and selects the next", async ({ page }) => {
  await page.goto("/approvals");
  await expect(page.getByRole("heading", { level: 2, name: "Request BL corrections" })).toBeVisible();
  await expect(queue(page).getByRole("button")).toHaveCount(5);
  for (const t of ["Trigger", "Reasoning", "If approved"]) await expect(page.getByText(t, { exact: true })).toBeVisible();
  await expect(page.getByText("Suggested by AI · Document check")).toBeVisible();
  await expect(page.getByText("97% confident").first()).toBeVisible();
  await expect(page.getByText(/Please amend BL draft EGLV 0904 1187 2215/)).toBeVisible();
  await expect(page.getByRole("switch", { name: "Allow this from now on" })).toBeVisible();
  await page.screenshot({ path: shot("approvals"), fullPage: true });

  await page.getByRole("toolbar", { name: "Decide" }).getByRole("button", { name: /Approve & send/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "Sent for you · BlueWave Logistics" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Chase DG declaration" })).toBeVisible();
  await expect(queue(page).getByRole("button", { name: /Request BL corrections/ })).toHaveCount(0);
  await expect(queue(page).getByRole("button")).toHaveCount(4);
  await expect(page).toHaveURL(/\?id=apr-dg-0418/);
});

test("approvals: edit before approving, and reject with a reason", async ({ page }) => {
  await page.goto("/approvals?id=apr-coa-0415");
  await expect(page.getByRole("heading", { level: 2, name: "Chase COA + certificate of origin" })).toBeVisible();
  await page.getByRole("toolbar", { name: "Decide" }).getByRole("button", { name: /^Edit/ }).click();
  const body = page.getByLabel("Message");
  await expect(body).toBeFocused();
  await body.fill("Dear QA team,\n\nPlease share the COA and CoO for batch PCM-2611 today.\n\nRegards,\nMeridian Exports");
  await page.getByRole("button", { name: "Done editing" }).click();
  await expect(page.getByText("Edited", { exact: true })).toBeVisible();
  await expect(page.getByText(/COA and CoO for batch PCM-2611 today/)).toBeVisible();

  await page.getByRole("toolbar", { name: "Decide" }).getByRole("button", { name: "Reject" }).click();
  const dialog = page.getByRole("dialog", { name: "Reject suggestion" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Reject suggestion" })).toBeDisabled();
  await dialog.getByRole("button", { name: "Already handled" }).click();
  await dialog.getByRole("button", { name: "Reject suggestion" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Rejected · Follow-ups will learn from your reason" })).toBeVisible();
  await expect(queue(page).getByRole("button", { name: /Chase COA/ })).toHaveCount(0);
});

test("approvals: deep link to a decision, pick another quote; money never runs on its own", async ({ page }) => {
  await page.goto("/approvals?id=apr-frt-0421");
  await expect(page.getByRole("heading", { level: 2, name: "Choose freight for Savannah" })).toBeVisible();
  await expect(page.getByText("Always asks you.")).toBeVisible();
  await expect(page.getByRole("switch")).toHaveCount(0);
  await page.getByRole("radio", { name: /Line A · direct/ }).check();
  const cta = page.getByRole("toolbar", { name: "Decide" }).getByRole("button", { name: /Book Line A/ });
  await expect(cta).toBeVisible();
  await cta.click();
  await expect(page.getByRole("status").filter({ hasText: "Booking request sent for you · Line A · direct" })).toBeVisible();
});

test("approvals: filters", async ({ page, isMobile }) => {
  test.skip(isMobile, "filters are hidden on phones (design)");
  await page.goto("/approvals");
  await page.getByRole("tab", { name: /Money/ }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Balance payment reminder" })).toBeVisible();
  await expect(queue(page).getByRole("button")).toHaveCount(1);
  await page.getByRole("tab", { name: /Decisions/ }).click();
  await expect(page.getByRole("heading", { level: 2, name: "Choose freight for Savannah" })).toBeVisible();
  await page.getByRole("tab", { name: /Deadline risk/ }).click();
  await expect(queue(page).getByRole("button")).toHaveCount(3);
  // the filter selects its first item; wait for that before stepping with J
  await expect(page.getByRole("heading", { level: 2, name: "Request BL corrections" })).toBeVisible();
  await page.keyboard.press("j");
  await expect(page.getByRole("heading", { level: 2, name: "Chase DG declaration" })).toBeVisible();
});

test("approvals: board, timeline and calendar views; clicking an item opens it in the list", async ({ page }) => {
  await page.goto("/approvals");
  const tabs = page.getByRole("tablist", { name: "Approvals view" });
  await expect(tabs.getByRole("tab")).toHaveCount(4);

  await tabs.getByRole("tab", { name: "Board" }).click();
  const board = page.getByRole("region", { name: "Approvals by assignee" });
  await expect(board.getByRole("group", { name: /^Unassigned, 1/ })).toBeVisible({ timeout: 15_000 });
  await expect(board.getByRole("group", { name: /^Arjun Rao, 2/ })).toBeVisible();
  await page.screenshot({ path: shot("approvals-board"), fullPage: true });

  // the deadline grouping is computed, so it can't be dragged
  await page.getByRole("tablist", { name: "Group board by" }).getByRole("tab", { name: "By deadline" }).click();
  await expect(page.getByText("Grouped by when each suggestion expires")).toBeVisible();
  await expect(page.getByRole("region", { name: "Approvals by deadline" }).getByRole("group", { name: /^Overdue/ })).toBeVisible();
  await page.getByRole("tablist", { name: "Group board by" }).getByRole("tab", { name: "Assigned to" }).click();

  await tabs.getByRole("tab", { name: "Calendar" }).click();
  await expect(page.getByRole("region", { name: "Approvals calendar" })).toBeVisible();
  await page.screenshot({ path: shot("approvals-calendar"), fullPage: true });

  await tabs.getByRole("tab", { name: "Timeline" }).click();
  const timeline = page.getByRole("region", { name: "Approvals timeline" });
  await expect(timeline).toBeVisible();
  await page.screenshot({ path: shot("approvals-timeline"), fullPage: true });
  await timeline.locator("button:visible", { hasText: "Chase DG declaration" }).first().click();
  await expect(tabs.getByRole("tab", { name: "List" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { level: 2, name: "Chase DG declaration" })).toBeVisible();
  await expect(page).toHaveURL(/\?id=apr-dg-0418/);

  // the view is remembered (a deep link with ?id= always opens the list)
  await tabs.getByRole("tab", { name: "Board" }).click();
  await page.goto("/approvals");
  await expect(page.getByRole("region", { name: "Approvals by assignee" })).toBeVisible({ timeout: 15_000 });

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("approvals: drag a card to reassign it; a refused drop says why and nothing is approved", async ({ page, isMobile }) => {
  await page.goto("/approvals");
  await page.getByRole("tablist", { name: "Approvals view" }).getByRole("tab", { name: "Board" }).click();
  const col = (key: string) => page.locator(`[data-board-col="${key}"]`);
  const card = (text: string) => page.getByRole("region", { name: "Approvals by assignee" }).getByRole("button", { name: new RegExp(text) });
  await expect(col("usr_arjun")).toBeVisible({ timeout: 15_000 });

  if (isMobile) {
    // touch devices: the keyboard path (Space, arrows, Space) is the same move
    await card("Choose freight for Savannah").focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Space");
  } else {
    const from = (await card("Choose freight for Savannah").boundingBox())!;
    const to = (await col("usr_arjun").boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) {
      await page.mouse.move(from.x + from.width / 2 + ((to.x + to.width / 2 - from.x - from.width / 2) * i) / 12, from.y + from.height / 2 + ((to.y + 60 - from.y - from.height / 2) * i) / 12);
    }
    await page.mouse.up();
  }
  await expect(page.getByRole("status").filter({ hasText: "Choose freight for Savannah · assigned to Arjun Rao" })).toBeVisible();
  await expect(col("usr_arjun").getByRole("button", { name: /Choose freight for Savannah/ })).toBeVisible();
  await expect(col("unassigned").getByRole("button", { name: /Choose freight/ })).toHaveCount(0);

  // a money approval can't go to someone whose role doesn't cover payments
  if (isMobile) {
    await card("Balance payment reminder").focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Space");
    await expect(page.getByRole("status").filter({ hasText: "Rohan Gupta has view-only access" })).toBeVisible();
  } else {
    // Vikram's column is off to the right; bring it into view, Neha's column sits just left of it
    await col("usr_vikram").scrollIntoViewIfNeeded();
    const from = (await card("Balance payment reminder").boundingBox())!;
    const to = (await col("usr_neha").boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) {
      await page.mouse.move(from.x + from.width / 2 + ((to.x + to.width / 2 - from.x - from.width / 2) * i) / 12, from.y + from.height / 2 + ((to.y + 60 - from.y - from.height / 2) * i) / 12);
    }
    await expect(col("usr_neha")).toContainText("can’t approve payments");
    await page.mouse.up();
    await expect(page.getByRole("status").filter({ hasText: "Neha Shah (Documentation) can’t approve payments" })).toBeVisible();
  }
  await expect(col("usr_vikram").getByRole("button", { name: /Balance payment reminder/ })).toBeVisible();

  // dragging never decides: everything is still waiting
  await page.getByRole("tablist", { name: "Approvals view" }).getByRole("tab", { name: "List" }).click();
  await expect(queue(page).getByRole("button")).toHaveCount(5);
});

test("approvals: ⌘F focuses search and filters every view; J/K don’t fire while typing", async ({ page }) => {
  await page.goto("/approvals");
  await expect(queue(page).getByRole("button")).toHaveCount(5);
  await page.keyboard.press("ControlOrMeta+f");
  const search = page.getByRole("searchbox", { name: "Search approvals" });
  await expect(search).toBeFocused();
  await page.keyboard.type("exp-0421 j");
  await expect(search).toHaveValue("exp-0421 j");
  await search.fill("bluewave");
  await expect(queue(page).getByRole("button")).toHaveCount(2);
  await expect(page.getByRole("heading", { level: 2, name: "Request BL corrections" })).toBeVisible();
  await page.screenshot({ path: shot("approvals-search"), fullPage: true });

  await page.getByRole("tablist", { name: "Approvals view" }).getByRole("tab", { name: "Board" }).click();
  const board = page.getByRole("region", { name: "Approvals by assignee" });
  await expect(board.getByRole("button", { name: /Request BL corrections|Chase DG declaration/ })).toHaveCount(2, { timeout: 15_000 });
  await expect(board.getByRole("button", { name: /Balance payment reminder/ })).toHaveCount(0);

  await search.fill("nothing like this");
  await expect(page.getByText("Nothing matches “nothing like this”")).toBeVisible();
  await search.focus();
  await page.keyboard.press("Escape");
  await expect(search).toHaveValue("");
  await expect(board.getByRole("button", { name: /Balance payment reminder/ })).toHaveCount(1);
});

test("approvals: unknown id", async ({ page }) => {
  await page.goto("/approvals?id=apr-nope");
  await expect(page.getByText("This approval doesn’t exist")).toBeVisible();
});
