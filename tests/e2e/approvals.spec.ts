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
  await page.keyboard.press("j");
  await expect(page.getByRole("heading", { level: 2, name: "Chase DG declaration" })).toBeVisible();
});

test("approvals: unknown id", async ({ page }) => {
  await page.goto("/approvals?id=apr-nope");
  await expect(page.getByText("This approval doesn’t exist")).toBeVisible();
});
