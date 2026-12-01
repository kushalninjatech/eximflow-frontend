import { expect, test } from "@playwright/test";

const shot = (name: string) => `tests/e2e/.screens/${name}-${test.info().project.name}.png`;

async function noHorizontalScroll(page: import("@playwright/test").Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test("onboarding: company step validates country-pack tax ids, then walks every step", async ({ page }) => {
  await page.goto("/onboarding");
  await expect(page.getByRole("heading", { level: 1, name: "Tell us about your company" })).toBeVisible();
  await expect(page.getByLabel("IEC")).toHaveValue("AABCM1234F");
  await page.screenshot({ path: shot("onboarding-company"), fullPage: true });
  await noHorizontalScroll(page);

  await page.getByLabel("GSTIN").fill("bad");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("GSTIN should look like 27AABCM1234F1Z5")).toBeVisible();
  await page.getByLabel("GSTIN").fill("27AABCM1234F1Z5");
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page).toHaveURL(/step=connect/);
  await expect(page.getByRole("heading", { level: 1, name: "Connect where your shipments live" })).toBeVisible();
  await page.getByRole("button", { name: "Connect WhatsApp Business" }).click();
  await expect(page.getByText(/WhatsApp Business connected/)).toBeVisible();
  await page.screenshot({ path: shot("onboarding-connect"), fullPage: true });
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page).toHaveURL(/step=import/);
  await page.getByRole("button", { name: "Skip" }).click();

  await expect(page).toHaveURL(/step=lanes/);
  await expect(page.getByRole("heading", { level: 1, name: "Pick rule packs for your lanes" })).toBeVisible();
  for (const name of [/DG chemicals/, /Pharma API/, /Textiles/]) await page.getByRole("button", { name }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Pick at least one lane, or skip this step for now.")).toBeVisible();
  await page.getByRole("button", { name: /Spices → GCC/ }).click();
  await page.screenshot({ path: shot("onboarding-lanes"), fullPage: true });
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page).toHaveURL(/step=team/);
  await page.getByLabel("Teammate 1 email").fill("not-an-email");
  await page.getByRole("button", { name: "Open my workspace" }).click();
  await expect(page.getByText("Enter a valid email address")).toBeVisible();
  await page.getByLabel("Teammate 1 email").fill("meera@meridian.example");
  await page.screenshot({ path: shot("onboarding-team"), fullPage: true });
  await page.getByRole("button", { name: "Open my workspace" }).click();
  await expect(page.getByText(/Workspace ready · 1 invite sent/)).toBeVisible();
  await expect(page).toHaveURL(/\/$/, { timeout: 60_000 });
});

test("onboarding: ?step=import maps a CSV with AI and confirms", async ({ page }) => {
  await page.goto("/onboarding?step=import");
  await expect(page.getByRole("heading", { level: 1, name: "Bring in your parties and products" })).toBeVisible();
  await page.locator("input[type=file]").setInputFiles({
    name: "parties.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Company Name,Country,E-mail,Mob / WhatsApp,Notify\nNordhavn Trading ApS,DK,ops@nordhavn.example,+45 5550 1234,Same as buyer\nCasa Verde Foods,ES,hola@casaverde.example,+34 555 0101,Accounts team\n"),
  });
  await expect(page.getByText("Mapped 4 of 5 columns.")).toBeVisible();
  await expect(page.getByText(/“Notify” could be the notify party or a contact for alerts/)).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Company Name maps to" })).toHaveText("Legal name");
  await page.screenshot({ path: shot("onboarding-import"), fullPage: true });
  await noHorizontalScroll(page);

  await page.getByRole("button", { name: /Confirm mapping & import/ }).click();
  await expect(page.getByText("Pick what “Notify” maps to.")).toBeVisible();
  await page.getByRole("combobox", { name: "Notify maps to" }).click();
  await page.getByRole("option", { name: "Contact for alerts" }).click();
  await page.getByRole("button", { name: /Confirm mapping & import/ }).click();
  await expect(page.getByText("Imported 2 parties.")).toBeVisible();

  // xlsx falls back to the canned header set.
  await page.locator("input[type=file]").setInputFiles({ name: "parties_2026.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: Buffer.from("PK") });
  await expect(page.getByText("Mapped 11 of 12 columns.")).toBeVisible();
  await expect(page.getByText("146 rows · uploaded")).toBeVisible();
});
