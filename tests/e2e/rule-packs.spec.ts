import { expect, test } from "@playwright/test";

test("rule packs: accept a suggested rule, preview it on a shipment, publish", async ({ page }) => {
  await page.goto("/rule-packs");
  const packs = page.getByRole("region", { name: "Your rule packs" });
  await expect(packs.getByRole("button", { name: /DG chemicals → EU/ })).toHaveAttribute("aria-pressed", "true");
  await expect(packs.getByRole("button", { name: /Global default/ })).toBeVisible();

  const editor = page.getByRole("region", { name: "Rule pack editor" });
  await expect(editor.getByRole("heading", { name: "DG chemicals → EU" })).toBeVisible();
  await expect(editor.locator(":visible", { hasText: /^DG declaration \(IMDG\)/ }).first()).toBeVisible();
  const suggestion = editor.getByRole("region", { name: /Suggested rule: Hamburg DG port notification/ });
  await expect(suggestion).toContainText("Awaiting your approval");
  await expect(suggestion).toContainText("EXP-0384");

  await page.screenshot({ path: `tests/e2e/.screens/rule-packs-${test.info().project.name}.png`, fullPage: true });

  await suggestion.getByRole("button", { name: "Add to pack" }).click();
  await expect(suggestion).toContainText("Added · publish to apply");
  await expect(editor.getByRole("button", { name: "Edit rule: Hamburg DG port notification" }).locator("visible=true")).toHaveCount(1);

  // deterministic preview from the rules, including the accepted one
  await editor.getByRole("button", { name: "Test on a shipment" }).click();
  const test1 = page.getByRole("dialog", { name: /Test DG chemicals → EU on a shipment/ });
  await expect(test1.getByText("7 documents required")).toBeVisible();
  await expect(test1).toContainText("Hamburg DG port notification");
  await test1.getByRole("combobox", { name: "Container" }).click();
  await page.getByRole("option", { name: "ISO tank" }).click();
  await expect(test1.getByText("8 documents required")).toBeVisible();
  await page.keyboard.press("Escape");

  await editor.getByRole("button", { name: "Publish v3.3" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Published v3.3" })).toBeVisible();
  await expect(editor).toContainText("Editing · v3.3");

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("rule packs: edit a rule in a dialog and filter by country pack", async ({ page }) => {
  await page.goto("/rule-packs");
  await page.getByRole("tab", { name: /USA/ }).click();
  const packs = page.getByRole("region", { name: "Your rule packs" });
  await expect(packs.getByRole("button")).toHaveCount(1);
  await packs.getByRole("button", { name: /Engineering → USA/ }).click();

  const editor = page.getByRole("region", { name: "Rule pack editor" });
  await editor.getByRole("button", { name: "Edit rule: ISPM-15 treatment certificate" }).locator("visible=true").click();
  const dialog = page.getByRole("dialog", { name: "Edit rule" });
  await dialog.getByLabel("Condition").fill("colour = red");
  await expect(dialog.getByRole("alert")).toContainText("isn’t a field");
  await expect(dialog.getByRole("button", { name: "Save rule" })).toBeDisabled();
  await dialog.getByLabel("Condition").fill("wooden packing and destination in (US, CA)");
  await dialog.getByLabel("Lead days").fill("4");
  await dialog.getByRole("button", { name: "Save rule" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Rule saved" })).toBeVisible();
  await expect(editor.getByRole("button", { name: "Publish v2.4" })).toBeEnabled();

  // reject the other pack's suggestion
  await page.getByRole("tab", { name: /All packs/ }).click();
  await packs.getByRole("button", { name: /Spices → GCC/ }).click();
  const s = editor.getByRole("region", { name: /Suggested rule: Sortex cleaning report/ });
  await s.getByRole("button", { name: "Reject" }).click();
  await expect(s).toContainText("Rejected");
});

test("rule packs: ⌘F finds packs by name and by their rules", async ({ page }) => {
  await page.goto("/rule-packs");
  const packs = page.getByRole("region", { name: "Your rule packs" });
  await expect(packs.getByRole("button", { name: /Spices → GCC/ })).toBeVisible({ timeout: 60_000 });
  await page.keyboard.press("ControlOrMeta+f");
  const search = page.getByRole("searchbox", { name: "Search rule packs and rules" });
  await expect(search).toBeFocused();

  // a pack by its own name
  await search.fill("korea");
  await expect(packs.getByRole("button")).toHaveCount(1);
  await expect(packs.getByRole("button", { name: /Textiles → Korea CEPA/ })).toBeVisible();

  // a pack by one of its rules, and only the matching rules in the editor
  await search.fill("tank cleaning");
  await expect(packs.getByRole("button")).toHaveCount(1);
  await expect(packs.getByRole("button", { name: /DG chemicals → EU/ })).toBeVisible();
  const editor = page.getByRole("region", { name: "Rule pack editor" });
  await expect(editor.getByText(/1 of \d+ rules match “tank cleaning”/)).toBeVisible();
  await expect(editor.getByRole("button", { name: "Edit rule: Tank cleaning certificate" }).locator("visible=true")).toBeVisible();
  await expect(editor.getByRole("button", { name: "Edit rule: Packing list, drum-wise" })).toHaveCount(0);
  await page.waitForTimeout(700); // let the entrance animations settle for the screenshot
  await page.screenshot({ path: `tests/e2e/.screens/rule-packs-search-${test.info().project.name}.png`, fullPage: true });

  await search.fill("nothing like this");
  await expect(page.getByText("No packs or rules match “nothing like this”")).toBeVisible();
  await search.press("Escape");
  await expect(packs.getByRole("button", { name: /Spices → GCC/ })).toBeVisible();
});
