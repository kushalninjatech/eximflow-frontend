import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * QA regression for Sell (pipeline, enquiries, quotations, proforma, sales orders), Buy (purchase orders, receipts,
 * RFQs, stock) and Masters (parties, products, price lists).
 *
 * - Route sweep on the responsive matrix (tablet portrait 768, tablet landscape 1024, monitor 1920, TV 2560):
 *   one <h1>, no sideways page scroll, nothing pushed past the viewport, axe clean (serious/critical), both themes.
 *   Desktop and phone are covered by routes.spec.ts.
 * - Phone: line tables read as cards, touch targets reach 44 px.
 * - Display rules: unit labels, money grouping by currency, right-to-left mirroring.
 * - Keyboard: each area's main action opens from the keyboard and Esc returns focus to it.
 */

const SO = "so000000-0000-4000-8000-000000000002";
const SO_DRAFT = "so000000-0000-4000-8000-000000000005";
const QUO = "q0000000-0000-4000-8000-000000000005";
const ENQ = "r0000000-0000-4000-8000-000000000004";
const PO = "00000041-0000-7000-8000-000000000001";
const LOT = "00000064-0000-7000-8000-000000000001";
const PARTY = "7d03200c-4163-4223-85f8-abea3ed0d6f1";
const PRODUCT = "00000011-0000-7000-8000-000000000001";
const PRICE_LIST = "00000021-0000-7000-8000-000000000001";

const ROUTES = [
  "/sales",
  "/sales/enquiries",
  `/sales/enquiries/${ENQ}`,
  "/sales/quotations",
  `/sales/quotations/${QUO}`,
  `/sales/quotations/${QUO}/costing`,
  `/sales/quotations/${QUO}/preview`,
  "/sales/orders",
  `/sales/orders/${SO}`,
  `/sales/orders/${SO}/lines`,
  `/sales/orders/${SO}/payments`,
  `/sales/orders/${SO_DRAFT}/proforma`,
  "/purchasing/orders",
  "/purchasing/orders/new",
  `/purchasing/orders/${PO}`,
  `/purchasing/orders/${PO}/preview`,
  "/purchasing/receipts",
  "/purchasing/rfqs",
  "/stock",
  `/stock/lots/${LOT}`,
  `/stock/lots/${LOT}/coa`,
  "/parties",
  `/parties/${PARTY}`,
  `/parties/${PARTY}/bank`,
  "/products",
  `/products/${PRODUCT}`,
  `/products/${PRODUCT}/classification`,
  `/products/${PRODUCT}/packing`,
  "/price-lists",
  `/price-lists/${PRICE_LIST}`,
];

const MATRIX = ["tablet-portrait", "tablet-landscape", "monitor", "tv"];

function base(): string {
  return process.env.E2E_BASE_URL ?? `http://localhost:${process.env.E2E_PORT ?? 3100}`;
}

async function cookie(page: Page, name: string, value: string) {
  const { hostname } = new URL(base());
  await page.context().addCookies([{ name, value, domain: hostname, path: "/" }]);
}

async function open(page: Page, url: string) {
  await page.goto(url);
  await expect(page.locator("h1").first()).toBeVisible();
  // Document previews keep a worker busy; settle on what the page shows instead of waiting forever.
  await page.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => undefined);
}

async function axe(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(250);
  // Sandboxed document frames (rendered paper) can't take axe's script; the paper is checked by the print spec.
  const sandboxed = (await page.locator("iframe[sandbox]").count()) > 0;
  const r = await new AxeBuilder({ page }).include("main").options({ iframes: !sandboxed }).setLegacyMode(sandboxed).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`)).toEqual([]);
}

/** No sideways page scroll and no element pushed past the viewport outside a scroll box. */
async function fits(page: Page) {
  const r = await page.evaluate(() => {
    const vw = window.innerWidth;
    const scrolls = (el: Element) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const s = getComputedStyle(p);
        if (/(auto|scroll|hidden|clip)/.test(s.overflowX) && p.scrollWidth > p.clientWidth + 1) return true;
      }
      return false;
    };
    const out: string[] = [];
    for (const el of document.querySelectorAll("main *")) {
      const b = el.getBoundingClientRect();
      if (!b.width || !b.height || el.closest(".sr-only,[aria-hidden=true]")) continue;
      if ((b.right > vw + 1 || b.left < -1) && !scrolls(el)) out.push(`${el.tagName.toLowerCase()} ${(el.textContent ?? "").trim().slice(0, 30)}`);
      if (out.length > 4) break;
    }
    return { over: document.documentElement.scrollWidth - vw, out };
  });
  expect(r.over).toBeLessThanOrEqual(1);
  expect(r.out).toEqual([]);
}

test.describe("route sweep on tablets, monitor and TV", () => {
  for (const route of ROUTES) {
    test(`${route} fits, one h1, axe clean in light and dark`, async ({ page }, info) => {
      test.slow();
      test.skip(!MATRIX.includes(info.project.name), "desktop and phone are covered by routes.spec.ts");
      for (const theme of ["light", "dark"]) {
        await cookie(page, "ef_theme", theme);
        await open(page, route);
        await expect(page.locator("h1")).toHaveCount(1);
        await fits(page);
        await axe(page);
      }
    });
  }
});

test.describe("phones", () => {
  test.beforeEach(async ({ page }, info) => {
    test.skip(info.project.name !== "phone", "phone layout");
    void page;
  });

  test("enquiry and order lines read as cards, not a sideways table", async ({ page }) => {
    for (const url of [`/sales/enquiries/${ENQ}`, `/sales/orders/${SO}`]) {
      await open(page, url);
      const table = page.locator("table.table-stack").first();
      await expect(table).toBeVisible();
      const r = await table.evaluate((t) => ({
        display: getComputedStyle(t).display,
        width: t.getBoundingClientRect().width,
        box: t.parentElement!.clientWidth,
        theadHeight: t.querySelector("thead")!.getBoundingClientRect().height,
        label: getComputedStyle(t.querySelector("td[data-label]")!, "::before").content,
      }));
      expect(r.display).toBe("block");
      expect(r.width).toBeLessThanOrEqual(r.box + 1);
      expect(r.theadHeight).toBeLessThanOrEqual(1);
      expect(r.label).not.toBe("none");
      await fits(page);
    }
  });

  test("reference chips and the record chain reach 44 px", async ({ page }) => {
    await open(page, `/sales/orders/${SO}`);
    const chip = page.getByRole("button", { name: /^Copy SO-/ }).first();
    const hit = await chip.evaluate((el) => parseFloat(getComputedStyle(el, "::after").height));
    expect(hit).toBeGreaterThanOrEqual(44);
    const link = page.getByRole("navigation", { name: /./ }).filter({ has: page.getByRole("link", { name: /RFQ-/ }) }).getByRole("link").first();
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });

  test("segmented controls have a 44 px hit area", async ({ page }) => {
    await open(page, `/sales/orders/${SO}?tab=documents`);
    const seg = page.getByRole("tab", { name: "Sea" });
    await expect(seg).toBeVisible();
    expect(await seg.evaluate((el) => parseFloat(getComputedStyle(el, "::after").height))).toBeGreaterThanOrEqual(44);
  });
});

test.describe("display rules", () => {
  test.beforeEach(async ({}, info) => {
    test.skip(info.project.name !== "desktop", "one width is enough for display rules");
  });

  test("foreign-currency amounts group internationally in an Indian workspace; rupees in lakhs", async ({ page }) => {
    await open(page, `/sales/orders/${SO}`);
    await expect(page.getByText("176,250.00").first()).toBeVisible();
    await expect(page.getByText("1,76,250.00")).toHaveCount(0);
    await open(page, "/purchasing/orders");
    await expect(page.getByText("14,80,000.00").first()).toBeVisible();
  });

  test("Buy and Masters show unit labels, not UN/ECE codes", async ({ page }) => {
    await open(page, "/stock");
    await expect(page.locator("main")).toContainText(" kg");
    await expect(page.locator("main")).not.toContainText(/\bKGM\b/);
    await open(page, "/purchasing/rfqs");
    await expect(page.locator("main")).not.toContainText(/\bKGM\b/);
  });

  test("right-to-left: list search puts its icon at the start and record fields mirror", async ({ page }) => {
    await cookie(page, "ef_locale", "ar-XB");
    await open(page, "/purchasing/orders");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    const search = page.getByRole("searchbox").first();
    const box = (await search.boundingBox())!;
    const icon = (await search.locator("xpath=..").locator("svg").first().boundingBox())!;
    expect(icon.x).toBeGreaterThan(box.x + box.width / 2);
    await fits(page);
    await open(page, `/sales/orders/${SO}`);
    await fits(page);
  });

  test("record field labels don't stretch on wide screens", async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await open(page, `/sales/enquiries/${ENQ}`);
    const label = page.locator("main dt").filter({ hasText: "Payment terms" }).first();
    expect((await label.boundingBox())!.width).toBeLessThanOrEqual(15 * 16 + 1);
  });
});

test.describe("keyboard: each area's main action", () => {
  test.beforeEach(async ({}, info) => {
    test.skip(info.project.name !== "desktop" && info.project.name !== "tablet-landscape", "keyboard paths on keyboard widths");
  });

  const cases: { url: string; action: RegExp; dialog: RegExp }[] = [
    { url: "/sales/enquiries", action: /^New enquiry$/, dialog: /enquiry/i },
    { url: "/sales/quotations", action: /^New quotation$/, dialog: /quotation/i },
    { url: `/sales/enquiries/${ENQ}`, action: /^Log follow-up$/, dialog: /follow-up/i },
    { url: `/stock/lots/${LOT}`, action: /^Record inspection$/, dialog: /inspection/i },
    { url: "/parties", action: /^Add party$/, dialog: /party/i },
    { url: "/products", action: /^New product$/, dialog: /product/i },
  ];
  for (const c of cases) {
    test(`${c.url}: ${c.action.source} opens from the keyboard and Esc returns focus`, async ({ page }) => {
      await open(page, c.url);
      const trigger = page.getByRole("button", { name: c.action }).filter({ visible: true }).first();
      await trigger.focus();
      await expect(trigger).toBeFocused();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog").last();
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(c.dialog);
      // Focus moves into the dialog and Tab stays inside it.
      await page.keyboard.press("Tab");
      expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
      // The first Esc may close an open picker inside the form; the next one closes the dialog.
      await page.keyboard.press("Escape");
      if (await dialog.isVisible()) await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();
    });
  }
});
