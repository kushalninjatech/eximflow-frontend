import { expect, test } from "@playwright/test";

const shot = (name: string) => `tests/e2e/.screens/${name}-${test.info().project.name}.png`;

test("parties directory, detail and learned facts", async ({ page, isMobile }) => {
  await page.goto("/parties");
  await expect(page.getByRole("heading", { level: 1, name: "Parties" })).toBeAttached();
  const directory = page.getByRole("region", { name: "Directory" });
  await expect(directory).toContainText("Rhein Chemie Handels GmbH");

  if (isMobile) {
    await page.screenshot({ path: shot("parties"), fullPage: true });
    await directory.getByRole("button", { name: /Rhein Chemie/ }).click();
    await expect(page).toHaveURL(/\?id=rhein-chemie/);
    await expect(directory).toBeHidden();
  }

  const detail = page.getByRole("region", { name: "Party detail" });
  await expect(detail.getByRole("heading", { level: 2, name: "Rhein Chemie Handels GmbH" })).toBeVisible();
  await expect(detail.getByRole("definition").first()).toHaveText("DE811204556");
  const learned = detail.getByRole("region", { name: "Learned from your history" });
  await expect(learned).toContainText("2 waiting for you to confirm · only confirmed facts are used");
  await expect(learned.getByText("Not used yet")).toHaveCount(2);
  if (!isMobile) await page.screenshot({ path: shot("parties"), fullPage: true });

  await learned.getByRole("button", { name: /Confirm: Notify party/ }).click();
  await expect(learned).toContainText("1 waiting for you to confirm");
  await expect(detail.getByRole("region", { name: "Document rules" })).toContainText("Learned · confirmed");
  await learned.getByRole("button", { name: /Forget: Usually pays/ }).click();
  await expect(learned).toContainText("All confirmed · used on every draft");
  await expect(learned.getByText("Forgotten", { exact: true })).toBeVisible();
  await expect(learned.getByText("Not used yet")).toHaveCount(0);

  if (isMobile) {
    await page.screenshot({ path: shot("parties-detail"), fullPage: true });
    await detail.getByRole("button", { name: "All parties" }).click();
    await expect(directory).toBeVisible();
  }
});

test("parties type filter, deep link and country-pack identifiers", async ({ page }) => {
  await page.goto("/parties?id=gujarat-solvents");
  const detail = page.getByRole("region", { name: "Party detail" });
  await expect(detail.getByRole("heading", { level: 2, name: "Gujarat Solvents Pvt Ltd" })).toBeVisible();
  const ids = detail.getByRole("definition");
  await expect(detail.getByText("GSTIN", { exact: true })).toBeVisible();
  await expect(ids.first()).toHaveText("24AACCG4421K1Z8");

  await detail.getByRole("button", { name: "Add rule" }).click();
  await detail.getByLabel("New document rule").fill("Lot number on every drum label");
  await detail.getByRole("button", { name: "Save rule" }).click();
  await expect(detail.getByRole("region", { name: "Document rules" })).toContainText("Lot number on every drum label");

  await page.goto("/parties");
  await page.getByRole("group", { name: "Party type" }).getByRole("button", { name: /Carriers/ }).click();
  const directory = page.getByRole("region", { name: "Directory" });
  await expect(directory.getByRole("button")).toHaveCount(2);
  await expect(directory).toContainText("Maersk");
});

test("parties board groups by type and opens a party", async ({ page }) => {
  await page.goto("/parties");
  await page.getByRole("tab", { name: "Board" }).click();
  const board = page.getByRole("region", { name: "Parties board" });
  await expect(board.getByRole("group", { name: "Customers, 9" })).toBeVisible();
  await page.screenshot({ path: shot("parties-board"), fullPage: true });
  await board.getByRole("button", { name: /BlueWave Logistics/ }).click();
  await expect(page).toHaveURL(/\?id=bluewave-logistics/);
  await expect(page.getByRole("region", { name: "Party detail" }).getByRole("heading", { level: 2, name: "BlueWave Logistics" })).toBeVisible();
});
