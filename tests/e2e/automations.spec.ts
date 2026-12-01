import { expect as baseExpect, test } from "@playwright/test";

// The shared dev server can be slow to compile on first hit; be patient rather than flaky.
const expect = baseExpect.configure({ timeout: 30_000 });
test.describe.configure({ timeout: 180_000 });

test("automations: levels, locked actions, suggestions and learned facts", async ({ page }) => {
  await page.goto("/automations");
  await expect(page.getByText("Tasks done today")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Smart inbox" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Freight quotes" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Never automatic" })).toBeVisible();

  // change Live tracking to Always ask (PUT /automations/{key}/policy via the mock)
  const tracking = page.getByRole("radiogroup", { name: "Live tracking approval level" });
  await tracking.getByRole("radio", { name: "Always ask" }).click();
  await expect(tracking.getByRole("radio", { name: "Always ask" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("Live tracking · Always ask")).toBeVisible();

  // earned autonomy: raise Follow-ups' routine reminders
  const followUps = page.getByRole("article", { name: "Follow-ups" });
  await expect(followUps.getByText("20 approvals without edits — raise to Ask if unsure?")).toBeVisible();
  await followUps.getByRole("button", { name: "Raise to Ask if unsure" }).click();
  await expect(followUps.getByText("20 approvals without edits")).toHaveCount(0);

  // per-action rules: never-automatic ones are locked, with no control to change them
  await followUps.getByRole("button", { name: /Rules by action/ }).click();
  await expect(followUps.getByLabel("First message to a new contact: Always ask, locked")).toBeVisible();
  await expect(followUps.locator("li[data-locked] [role=combobox]")).toHaveCount(0);
  await expect(followUps.getByRole("combobox", { name: /^Routine SI \/ VGM reminder to your regular forwarder/ })).toHaveText("Ask if unsure");

  // learned facts
  await page.getByRole("button", { name: /^Remember: Busan Textile/ }).click();
  await expect(page.getByText("✓ Remembered")).toBeVisible();
  await expect(page.getByRole("heading", { name: "2 things learned this week" })).toBeVisible();

  await page.screenshot({ path: `tests/e2e/.screens/automations-${test.info().project.name}.png`, fullPage: true });

  // pause all → confirm → banner → resume
  await page.getByRole("button", { name: "Pause all automations" }).click();
  await page.getByRole("button", { name: "Pause all", exact: true }).click();
  await expect(page.getByText("All automations are paused.")).toBeVisible();
  await page.getByRole("button", { name: "Resume all automations" }).click();
  await expect(page.getByText("All automations are paused.")).toHaveCount(0);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("automations: ⌘F filters the automation cards", async ({ page }) => {
  await page.goto("/automations");
  await expect(page.getByRole("heading", { name: "Smart inbox" })).toBeVisible();
  await page.keyboard.press("ControlOrMeta+f");
  const search = page.getByRole("searchbox", { name: "Search automations" });
  await expect(search).toBeFocused();
  await search.fill("freight");
  await expect(page.getByRole("heading", { name: "Freight quotes" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Smart inbox" })).toHaveCount(0);
  await expect(page.getByText(/1 of \d+/)).toBeVisible();
  await page.waitForTimeout(700); // let the entrance animations settle for the screenshot
  await page.screenshot({ path: `tests/e2e/.screens/automations-search-${test.info().project.name}.png`, fullPage: true });
  await search.fill("zzz");
  await expect(page.getByText("No automations match “zzz”")).toBeVisible();
  await search.press("Escape");
  await expect(page.getByRole("heading", { name: "Smart inbox" })).toBeVisible();
});
