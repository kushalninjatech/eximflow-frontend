import { expect, test, type Page } from "@playwright/test";

const shot = (page: Page, name: string) => page.screenshot({ path: `tests/e2e/.screens/${name}-${test.info().project.name}.png`, fullPage: true });

async function noSideScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "horizontal page overflow (px)").toBeLessThanOrEqual(1);
}

test.describe("shipments list", () => {
  test("lists every shipment grouped by stage and switches views", async ({ page, isMobile }) => {
    await page.goto("/shipments", { timeout: 90_000 });
    await expect(page.getByRole("heading", { level: 1, name: "Shipments" })).toBeAttached();
    await expect(page.getByRole("tab", { name: /All active 38/ })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator("a:visible", { hasText: "Rhein Chemie Handel GmbH" }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /At sea\s*14/ })).toBeVisible();
    const layout = page.getByRole("tablist", { name: "Layout" });
    await expect(layout.getByRole("tab")).toHaveText(["List", "Board", "Timeline", "Calendar", "Map"]);
    await noSideScroll(page);
    await shot(page, "shipments");

    await page.getByRole("tab", { name: "Needs attention" }).click();
    await expect(page.getByText("9 of 38 shown")).toBeVisible();
    await page.getByRole("tab", { name: "All active" }).click();

    await layout.getByRole("tab", { name: "Board" }).click();
    await expect(page.getByRole("region", { name: "Board" })).toBeVisible();
    await expect(page.getByRole("group", { name: /At sea, 14/ })).toBeAttached();
    await noSideScroll(page);
    await shot(page, "shipments-board");

    await layout.getByRole("tab", { name: "Timeline" }).click();
    await expect(page.getByRole("region", { name: "Timeline" })).toBeVisible();
    if (!isMobile) await expect(page.getByText("Payment window")).toBeVisible();
    await expect(page.locator("a:visible", { hasText: "EXP-0418" }).first()).toBeVisible();
    await page.getByRole("button", { name: "3 months" }).click();
    await page.getByRole("button", { name: "Later" }).click();
    await page.getByRole("button", { name: "Today" }).click();
    await noSideScroll(page);
    await shot(page, "shipments-timeline");

    await layout.getByRole("tab", { name: "Calendar" }).click();
    const cal = page.getByRole("region", { name: "Calendar" });
    await expect(cal).toBeVisible();
    await expect(cal.getByRole("link").first()).toBeVisible();
    const range = await cal.getByRole("heading", { level: 2 }).innerText();
    await cal.getByRole("button", { name: "Next week" }).click();
    await expect(cal.getByRole("heading", { level: 2 })).not.toHaveText(range);
    await cal.getByRole("button", { name: "Today" }).click();
    await expect(cal.getByRole("heading", { level: 2 })).toHaveText(range);
    await noSideScroll(page);
    await shot(page, "shipments-calendar");

    await layout.getByRole("tab", { name: "Map" }).click();
    await expect(page.getByRole("img", { name: /World map with \d+ trade lanes/ })).toBeVisible();
    await page.getByRole("button", { name: /^EXP-0409\s*KRPUS/ }).click();
    await expect(page.getByText("Combed cotton yarn 30s")).toBeVisible();
    await noSideScroll(page);
    await shot(page, "shipments-map");

    // the view is remembered for this user
    await page.reload();
    await expect(page.getByRole("tab", { name: "Map", exact: true })).toHaveAttribute("aria-selected", "true");
    await page.getByRole("tab", { name: "List", exact: true }).click();
  });

  test("⌘F focuses the search, which filters every view", async ({ page }) => {
    await page.goto("/shipments", { timeout: 90_000 });
    await expect(page.getByText("38 of 38 shown")).toBeVisible({ timeout: 30_000 });
    await page.keyboard.press("ControlOrMeta+f");
    const search = page.getByRole("searchbox", { name: "Search shipments" });
    await expect(search).toBeFocused();
    await page.keyboard.type("Busan");
    await expect(page.getByText("2 of 38 shown")).toBeVisible();
    await page.getByRole("tab", { name: "Board", exact: true }).click();
    await expect(page.getByRole("region", { name: "Board" }).getByRole("link")).toHaveCount(2);
    await page.getByRole("tab", { name: "Timeline", exact: true }).click();
    await expect(page.getByRole("region", { name: "Timeline" }).getByRole("link", { name: /EXP-04(09|29)/ }).first()).toBeVisible();
    await expect(page.getByRole("region", { name: "Timeline" }).getByRole("link", { name: /EXP-0418/ })).toHaveCount(0);
    await search.press("Escape");
    await expect(page.getByText("38 of 38 shown")).toBeVisible();
    await page.getByRole("tab", { name: "List", exact: true }).click();
  });

  test("board: drag a card one stage forward; refused moves say why", async ({ page, isMobile }) => {
    await page.goto("/shipments", { timeout: 90_000 });
    await expect(page.getByText("38 of 38 shown")).toBeVisible({ timeout: 30_000 });
    await page.getByRole("tab", { name: "Board", exact: true }).click();
    const board = page.getByRole("region", { name: "Board" });
    await expect(board.getByRole("group", { name: "Planning, 5" })).toBeAttached();
    await expect(board.getByRole("group", { name: "Booking, 4" })).toBeAttached();

    const card = (ref: string) => board.getByRole("link", { name: new RegExp(ref) });
    if (isMobile) {
      // touch drags need a long press; the keyboard path covers the same move
      await card("EXP-0425").focus();
      await page.keyboard.press("Space");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("Space");
    } else {
      const from = (await card("EXP-0425").boundingBox())!;
      const to = (await board.locator('[data-board-col="booking"]').boundingBox())!;
      await page.mouse.move(from.x + from.width / 2, from.y + 20);
      await page.mouse.down();
      for (let i = 1; i <= 12; i++) await page.mouse.move(from.x + from.width / 2 + ((to.x + to.width / 2 - from.x - from.width / 2) * i) / 12, from.y + 20 + ((to.y + 60 - from.y - 20) * i) / 12);
      await expect(board.locator('[data-board-col="booking"]')).toHaveClass(/outline-action/);
      await page.mouse.up();
    }
    await expect(board.getByRole("group", { name: "Booking, 5" })).toBeAttached();
    await expect(board.getByRole("group", { name: "Planning, 4" })).toBeAttached();
    await expect(board.getByRole("group", { name: "Booking, 5" }).getByRole("link", { name: /EXP-0425/ })).toBeAttached();
    await shot(page, "shipments-board-moved");

    // a skip is refused with its reason, and the card stays put
    if (isMobile) {
      await card("EXP-0429").focus();
      await page.keyboard.press("Space");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("Space");
    } else {
      const from = (await card("EXP-0429").boundingBox())!;
      const to = (await board.locator('[data-board-col="docs"]').boundingBox())!;
      await page.mouse.move(from.x + from.width / 2, from.y + 20);
      await page.mouse.down();
      for (let i = 1; i <= 12; i++) await page.mouse.move(from.x + from.width / 2 + ((to.x + to.width / 2 - from.x - from.width / 2) * i) / 12, from.y + 20 + ((to.y + 60 - from.y - 20) * i) / 12);
      await expect(board.locator('[data-board-col="docs"]').getByText("Move one stage at a time: EXP-0429 goes to Booking next.")).toBeVisible();
      await page.mouse.up();
    }
    await expect(page.getByText("Move one stage at a time: EXP-0429 goes to Booking next.").first()).toBeAttached();
    await expect(board.getByRole("group", { name: "Planning, 4" }).getByRole("link", { name: /EXP-0429/ })).toBeAttached();

    // a blocking document mismatch holds EXP-0409 in customs
    await card("EXP-0409").focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Space");
    await expect(page.getByText(/EXP-0409 has a blocking document mismatch\. Resolve it in Document review/).first()).toBeAttached();
    await expect(board.getByRole("group", { name: /^Customs, 4/ }).getByRole("link", { name: /EXP-0409/ })).toBeAttached();

    // the file shows the new stage
    await card("EXP-0425").click();
    await expect(page.getByRole("heading", { level: 1, name: "EXP-0425" })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator("main").getByText("Booking", { exact: true }).first()).toBeVisible();
    await page.goto("/shipments");
    await page.getByRole("tab", { name: "List", exact: true }).click();
  });

  test("risk grouping is locked and says how to move things", async ({ page }) => {
    await page.goto("/shipments", { timeout: 90_000 });
    await page.getByRole("tab", { name: "Board", exact: true }).click();
    await page.getByRole("button", { name: "Display options" }).click();
    await page.getByRole("dialog", { name: "Display options" }).getByRole("button", { name: "Risk" }).click();
    await page.keyboard.press("Escape");
    await expect(page.getByText(/Risk is worked out from deadlines, documents and payments/)).toBeVisible();
    await expect(page.getByRole("region", { name: "Board" }).getByRole("link").first()).not.toHaveAttribute("aria-roledescription", /.+/);
    await page.getByRole("button", { name: "Display options" }).click();
    await page.getByRole("dialog", { name: "Display options" }).getByRole("button", { name: "Stage" }).click();
    await page.getByRole("tab", { name: "List", exact: true }).click();
  });

  test("display options group by risk and filter by cargo, port and customer", async ({ page }) => {
    await page.goto("/shipments", { timeout: 90_000 });
    await page.getByRole("button", { name: "Display options" }).click();
    const dlg = page.getByRole("dialog", { name: "Display options" });
    await dlg.getByRole("button", { name: "Risk" }).click();
    await expect(page.getByRole("button", { name: /Needs action\s*3/ })).toBeVisible();
    await dlg.getByRole("button", { name: "Stage" }).click();
    await dlg.getByRole("switch", { name: "Show empty groups" }).click();
    await page.keyboard.press("Escape");

    await page.getByRole("searchbox", { name: "Search shipments" }).fill("crankshaft");
    await expect(page.getByText("1 of 38 shown")).toBeVisible();
    // empty stages still show because "Show empty groups" is on
    await expect(page.getByRole("button", { name: /Planning\s*0/ })).toBeVisible();
    await page.getByRole("searchbox", { name: "Search shipments" }).press("Escape");

    await page.getByRole("button", { name: "Filter" }).click();
    const filters = page.getByRole("dialog", { name: "Filters" });
    await filters.getByRole("combobox", { name: "Stage" }).click();
    await page.getByRole("option", { name: "At sea" }).click();
    await expect(page.getByText("14 of 38 shown")).toBeVisible();
    await filters.getByRole("button", { name: "Clear these filters" }).click();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Display options" }).click();
    await page.getByRole("dialog", { name: "Display options" }).getByRole("switch", { name: "Show empty groups" }).click();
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

  test("New shipment: pick a buyer with the keyboard, create, and land on the file", async ({ page }) => {
    await page.goto("/shipments?new=1", { timeout: 90_000 });
    const dlg = page.getByRole("dialog", { name: "New shipment" });
    await expect(dlg).toBeVisible({ timeout: 30_000 });
    await expect(dlg.getByText(/Rule packs will require \d+ documents/)).toBeVisible();
    await noSideScroll(page);
    await shot(page, "shipments-new");

    await dlg.getByRole("button", { name: "Create shipment" }).click();
    await expect(dlg.getByText("Pick the buyer for this shipment, or add a new one.")).toBeVisible();
    const customer = dlg.getByRole("combobox", { name: "Customer" });
    await expect(customer).toBeFocused();
    await page.keyboard.type("Nordtex");
    await expect(page.getByRole("option", { name: /Nordtex GmbH/ })).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(customer).toHaveValue("Nordtex GmbH");

    await dlg.getByLabel("Cargo", { exact: true }).fill("Cotton yarn Ne 30/1, 18 MT");
    await dlg.locator("label", { hasText: /^Textiles$/ }).click();
    await expect(dlg.getByRole("radio", { name: "Textiles" })).toBeChecked();
    const pod = dlg.getByRole("combobox", { name: "Port of discharge" });
    await pod.click();
    await pod.fill("hamburg");
    await page.keyboard.press("Enter");
    await expect(pod).toHaveValue("Hamburg");
    await dlg.getByRole("combobox", { name: "Payment terms" }).click();
    await page.getByRole("option", { name: /LC at sight/ }).click();
    await dlg.getByLabel("Order value").fill("118000");
    await expect(dlg.getByText("Textiles → EU")).toBeVisible();
    await shot(page, "shipments-new-filled");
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
