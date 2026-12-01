import { expect, test, type Page } from "@playwright/test";

const shot = (page: Page, name: string) => page.screenshot({ path: `tests/e2e/.screens/${name}-${test.info().project.name}.png`, fullPage: true });

async function noSideScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "horizontal page overflow (px)").toBeLessThanOrEqual(1);
}

test.describe("shipments list", () => {
  test("lists every shipment grouped by stage and switches layouts", async ({ page }) => {
    await page.goto("/shipments");
    await expect(page.getByRole("heading", { level: 1, name: "Shipments" })).toBeAttached();
    await expect(page.getByRole("tab", { name: /All active 38/ })).toBeVisible();
    await expect(page.locator("a:visible", { hasText: "Rhein Chemie Handel GmbH" }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /At sea\s*14/ })).toBeVisible();
    await noSideScroll(page);
    await shot(page, "shipments");

    await page.getByRole("tab", { name: "Needs attention" }).click();
    await expect(page.getByText("9 of 38 shown")).toBeVisible();
    await page.getByRole("tab", { name: "All active" }).click();

    await page.getByRole("tab", { name: "Board", exact: true }).click();
    await expect(page.getByRole("region", { name: "Board" })).toBeVisible();
    await expect(page.getByRole("group", { name: /At sea, 14/ })).toBeVisible();
    await noSideScroll(page);
    await shot(page, "shipments-board");

    await page.getByRole("tab", { name: "Timeline", exact: true }).click();
    await expect(page.getByText("Payment window")).toBeVisible();
    await expect(page.locator("a:visible", { hasText: "EXP-0418" }).first()).toBeVisible();
    await noSideScroll(page);
    await shot(page, "shipments-timeline");

    await page.getByRole("tab", { name: "Calendar", exact: true }).click();
    await expect(page.getByText("Cut-offs, sailings, arrivals and payment dates from every booking")).toBeVisible();
    await expect(page.getByRole("link", { name: /DG declaration cut-off/ }).first()).toBeVisible();
    const range = await page.getByRole("heading", { level: 2 }).first().innerText();
    await page.getByRole("button", { name: "Next week" }).click();
    await expect(page.getByRole("heading", { level: 2 }).first()).not.toHaveText(range);
    await page.getByRole("button", { name: "This week" }).click();
    await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText(range);
    await noSideScroll(page);
    await shot(page, "shipments-calendar");

    await page.getByRole("tab", { name: "Map", exact: true }).click();
    await expect(page.getByRole("img", { name: /World map with \d+ trade lanes/ })).toBeVisible();
    await page.getByRole("button", { name: /^EXP-0409\s*KRPUS/ }).click();
    await expect(page.getByText("Combed cotton yarn 30s")).toBeVisible();
    await noSideScroll(page);
    await shot(page, "shipments-map");

    // the layout is remembered for this user
    await page.reload();
    await expect(page.getByRole("tab", { name: "Map", exact: true })).toHaveAttribute("aria-selected", "true");
  });

  test("display options group by risk and filter by cargo, port and customer", async ({ page }) => {
    await page.goto("/shipments");
    await page.getByRole("button", { name: "Display options" }).click();
    const dlg = page.getByRole("dialog", { name: "Display options" });
    await dlg.getByRole("button", { name: "Risk" }).click();
    await expect(page.getByRole("button", { name: /Needs action\s*3/ })).toBeVisible();
    await dlg.getByRole("button", { name: "Stage" }).click();
    await dlg.getByRole("switch", { name: "Show empty groups" }).click();
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "Filter" }).click();
    await page.getByRole("dialog", { name: "Filters" }).getByRole("searchbox").fill("crankshaft");
    await page.keyboard.press("Escape");
    await expect(page.getByText("1 of 38 shown")).toBeVisible();
    // empty stages still show because "Show empty groups" is on
    await expect(page.getByRole("button", { name: /Planning\s*0/ })).toBeVisible();
    await page.getByRole("button", { name: "Filter" }).click();
    await page.getByRole("button", { name: "Clear these filters" }).click();
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "+ Port" }).click();
    await page.getByRole("option", { name: /KRPUS/ }).click();
    await expect(page.getByText("2 of 38 shown")).toBeVisible();
    await page.getByRole("button", { name: "Clear port filter" }).click();
    await expect(page.getByText("38 of 38 shown")).toBeVisible();

    await page.getByRole("button", { name: "Save current view" }).click();
    await page.getByLabel("Name").fill("Busan lane");
    await page.getByRole("button", { name: "Save view" }).click();
    await expect(page.getByRole("tab", { name: /Busan lane/ })).toHaveAttribute("aria-selected", "true");
  });

  test("creates a shipment from ?new=1 and opens it", async ({ page }) => {
    await page.goto("/shipments?new=1");
    const dlg = page.getByRole("dialog", { name: "New shipment" });
    await expect(dlg).toBeVisible();
    await dlg.getByRole("button", { name: "Create shipment" }).click();
    await expect(dlg.getByText("Add the buyer for this shipment.")).toBeVisible();
    await dlg.getByLabel("Customer").fill("Nordtex GmbH");
    await dlg.getByLabel("Cargo", { exact: true }).fill("Cotton yarn Ne 30/1, 18 MT");
    await dlg.getByLabel("Port of discharge").selectOption("DEHAM");
    await dlg.getByLabel("Payment terms").selectOption("LC at sight");
    await dlg.getByRole("button", { name: "Create shipment" }).click();
    await expect(page).toHaveURL(/\/shipments\/EXP-0430$/, { timeout: 60_000 });
    await expect(page.getByRole("heading", { level: 1, name: "EXP-0430" })).toBeVisible();
    await expect(page.getByText("Nordtex GmbH · Cotton yarn Ne 30/1, 18 MT")).toBeVisible();
  });
});

test.describe("shipment file", () => {
  test("EXP-0418 shows cut-offs, documents and runs header actions", async ({ page, isMobile }) => {
    await page.goto("/shipments/EXP-0418");
    await expect(page.getByRole("heading", { level: 1, name: "EXP-0418" })).toBeVisible();
    await expect(page.getByText("DG · Class 3 · UN 1173")).toBeVisible();
    await expect(page.getByText("On track, with one risk.")).toBeVisible();
    await expect(page.getByText("DG declaration to carrier")).toBeVisible();
    await expect(page.getByRole("region", { name: "Documents" }).getByText(/\d+\/\d+ verified/)).toBeVisible();
    await expect(page.getByRole("region", { name: "Cut-offs" }).getByText(/^\d\d:\d\d:\d\d$/).first()).toBeVisible();
    await noSideScroll(page);
    await shot(page, "shipment-file");

    await page.getByRole("button", { name: "Run cross-check" }).click();
    await expect(page.getByText(/documents agree on parties/)).toBeVisible();

    if (isMobile) await page.locator("main header").getByRole("button", { name: "More", exact: true }).click();
    await page.getByRole("button", { name: "Share with buyer" }).click();
    await expect(page.getByText("Buyer update drafted · waiting in Approvals")).toBeVisible();
    await expect(page.getByRole("link", { name: /Shipment update to Rhein Chemie/ })).toHaveAttribute("href", /\/approvals\?id=/);

    if (isMobile) await page.locator("main header").getByRole("button", { name: "More", exact: true }).click();
    await page.getByRole("button", { name: "Generate doc pack" }).click();
    await expect(page.getByText(/Doc pack drafted/)).toBeVisible();

    await page.getByRole("tab", { name: /Messages/ }).click();
    await expect(page.getByRole("link", { name: /DGD for EXP-0418/ })).toHaveAttribute("href", /\/inbox\?thread=/);
    await page.getByRole("tab", { name: /Containers/ }).click();
    await expect(page.getByRole("cell", { name: /^HLXU\d{7}$/ }).first()).toBeVisible();
    await page.getByRole("tab", { name: /Tasks/ }).click();
    const box = page.getByRole("checkbox", { checked: false }).first();
    const id = await box.getAttribute("id");
    await box.click();
    await expect(page.locator(`#${id}`)).toBeChecked();
  });

  test("EXP-0409 links its BL draft mismatch to document review", async ({ page }) => {
    await page.goto("/shipments/EXP-0409");
    await expect(page.getByRole("heading", { level: 1, name: "EXP-0409" })).toBeVisible();
    await expect(page.getByRole("link", { name: /BL draft.*Mismatch/ })).toHaveAttribute("href", "/documents/doc-bl-0409");
    await page.getByRole("button", { name: "Run cross-check" }).click();
    await expect(page.getByText("2 mismatches.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Open BL draft" })).toHaveAttribute("href", "/documents/doc-bl-0409");
    await noSideScroll(page);
    await shot(page, "shipment-file-0409");
  });

  test("every ref Operations links to resolves", async ({ page }) => {
    for (const ref of ["EXP-0421", "EXP-0415", "EXP-0402", "EXP-0397", "EXP-0391", "EXP-0384"]) {
      await page.goto(`/shipments/${ref}`);
      await expect(page.getByRole("heading", { level: 1, name: ref })).toBeVisible();
      await expect(page.getByText("Plan & cut-offs")).toBeVisible();
    }
  });

  test("unknown refs show a not-found state", async ({ page }) => {
    await page.goto("/shipments/EXP-9999");
    await expect(page.getByText("No shipment EXP-9999")).toBeVisible();
    const res = await page.goto("/shipments/not-a-ref");
    expect(res?.status()).toBe(404);
  });
});
