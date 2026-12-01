import { expect, test } from "@playwright/test";

const shot = (name: string) => `tests/e2e/.screens/${name}-${test.info().project.name}.png`;

test("settings: company form validates and saves", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByRole("tab", { name: "Company", selected: true })).toBeVisible();
  const gstin = page.getByLabel("GSTIN");
  await expect(gstin).toHaveValue("27AABCM1234F1Z5");
  await gstin.fill("123");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("GSTIN should look like 27AABCM1234F1Z5")).toBeVisible();
  // Country drives the tax ids: the UAE pack asks for a TRN, not a GSTIN.
  await page.getByRole("combobox", { name: "Country" }).click();
  await page.getByRole("option", { name: /United Arab Emirates/ }).click();
  await expect(page.getByLabel("GSTIN")).toHaveCount(0);
  await page.getByLabel("TRN").fill("100123456700003");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Company details saved")).toBeVisible();
  await page.getByRole("combobox", { name: "Country" }).click();
  await page.getByRole("option", { name: /India/ }).click();
  await expect(page.getByRole("combobox", { name: "Country" })).toContainText("India");
  await page.screenshot({ path: shot("settings-company"), fullPage: true });
});

test("settings: invite a teammate and change a role", async ({ page }) => {
  await page.goto("/settings?tab=team");
  await expect(page.getByRole("heading", { name: "Team & roles" })).toBeVisible();
  await expect(page.getByText("Neha Shah", { exact: true })).toBeVisible();
  await page.screenshot({ path: shot("settings-team"), fullPage: true });

  await page.getByRole("button", { name: "Invite teammate" }).click();
  const dialog = page.getByRole("dialog", { name: "Invite teammate" });
  await dialog.getByRole("button", { name: "Send invite" }).click();
  await expect(dialog.getByText("Enter a valid email address")).toBeVisible();
  await dialog.getByLabel("Work email").fill("kiran@meridian.example");
  await dialog.getByRole("combobox", { name: "Role" }).click();
  await page.getByRole("option", { name: "Documentation" }).click();
  await expect(dialog.getByRole("combobox", { name: "Role" })).toHaveText("Documentation");
  await dialog.getByRole("button", { name: "Send invite" }).click();
  await expect(page.getByText("Invite sent to kiran@meridian.example")).toBeVisible();
  await expect(page.getByText("kiran@meridian.example").first()).toBeVisible();

  await page.getByRole("combobox", { name: "Role for Rohan Gupta" }).click();
  await page.getByRole("option", { name: "Accounts" }).click();
  await expect(page.getByText("Rohan Gupta is now Accounts")).toBeVisible();
});

test("settings: approval limits, numbering preview, audit paging, export", async ({ page }) => {
  await page.goto("/settings?tab=limits");
  await expect(page.getByRole("heading", { name: "Approval limits" })).toBeVisible();
  const ops = page.getByLabel("Logistics lead limit (USD)");
  await ops.fill("12.345");
  await page.getByRole("button", { name: "Save limits" }).click();
  await expect(page.getByText("Enter an amount like 25000 or 25000.50")).toBeVisible();
  await ops.fill("120000");
  await expect(page.getByText("Up to $120,000.00")).toBeVisible();
  await page.getByRole("button", { name: "Save limits" }).click();
  await expect(page.getByText("Approval limits saved")).toBeVisible();
  await page.screenshot({ path: shot("settings-limits"), fullPage: true });

  await page.getByRole("tab", { name: "Numbering" }).click();
  await expect(page).toHaveURL(/tab=numbering/);
  const pi = page.getByLabel("Next Proforma invoice number");
  await expect(pi).toHaveText(/^PI\/\d{2}-\d{2}\/089$/);
  await page.getByLabel("Proforma invoice next number").fill("120");
  await expect(pi).toHaveText(/^PI\/\d{2}-\d{2}\/120$/);
  await page.getByLabel("Proforma invoice next number").fill("12");
  await page.getByRole("button", { name: "Save series" }).click();
  await expect(page.getByText("Next number must be above the last number issued")).toBeVisible();
  await page.getByLabel("Proforma invoice next number").fill("120");
  await page.getByRole("button", { name: "Save series" }).click();
  await expect(page.getByText("Numbering series saved")).toBeVisible();
  await page.screenshot({ path: shot("settings-numbering"), fullPage: true });

  await page.getByRole("tab", { name: "Audit log" }).click();
  await expect(page.getByText("Showing 8 entries")).toBeVisible();
  await page.getByRole("button", { name: "Load more" }).click();
  await expect(page.getByText("Showing 16 entries")).toBeVisible();
  await expect(page.getByText("Updated numbering series").filter({ visible: true }).first()).toBeVisible();
  await page.screenshot({ path: shot("settings-audit"), fullPage: true });

  await page.getByRole("tab", { name: "Billing" }).click();
  await expect(page.getByText("Fleet")).toBeVisible();
  await page.screenshot({ path: shot("settings-billing"), fullPage: true });

  await page.getByRole("tab", { name: "Security & data" }).click();
  await page.getByRole("radio", { name: /^Audit log/ }).check();
  await page.getByRole("button", { name: "Request export" }).click();
  await expect(page.getByText("Export requested — we'll email a link")).toBeVisible();
  await page.screenshot({ path: shot("settings-security"), fullPage: true });

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("settings: ⌘F searches the team and the audit log, and opens the find bar elsewhere", async ({ page }) => {
  await page.goto("/settings?tab=team");
  const person = (name: string) => page.locator("li", { hasText: name });
  await expect(person("Neha Shah")).toBeVisible({ timeout: 60_000 });
  await page.keyboard.press("ControlOrMeta+f");
  const team = page.getByRole("searchbox", { name: "Search team" });
  await expect(team).toBeFocused();
  await team.fill("arjun");
  await expect(person("Neha Shah")).toHaveCount(0);
  await expect(person("Arjun Rao")).toBeVisible();
  await expect(page.getByText(/1 of \d+ people/)).toBeVisible();

  await page.getByRole("tab", { name: "Audit log" }).click();
  await expect(page.getByText("Showing 8 entries")).toBeVisible();
  await page.keyboard.press("ControlOrMeta+f");
  const audit = page.getByRole("searchbox", { name: "Search audit log" });
  await expect(audit).toBeFocused();
  await audit.fill("bank-change");
  await expect(page.getByText("Showing 1 entry matching “bank-change”")).toBeVisible();
  await expect(page.getByText("Held suspicious bank-change email").filter({ visible: true })).toBeVisible();
  await page.screenshot({ path: shot("settings-audit-search"), fullPage: true });

  // no records on Company: ⌘F opens the page find bar instead
  await page.getByRole("tab", { name: "Company" }).click();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+f");
  await expect(page.getByRole("textbox", { name: "Find on this page" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("search", { name: "Find on this page" })).toHaveCount(0);
});
