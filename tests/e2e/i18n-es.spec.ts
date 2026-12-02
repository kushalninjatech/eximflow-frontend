import { expect, test, type Page } from "@playwright/test";

/**
 * Spanish (wave F8): the main routes render in Spanish at phone (390) and laptop (1440) widths without
 * horizontal page scroll, and the language picker switches the UI. Screenshots land in $E2E_SHOTS when set.
 */

const SHOTS = process.env.E2E_SHOTS;

const ROUTES: { path: string; heading: RegExp }[] = [
  { path: "/", heading: /Operaciones|Buenos días|Buenas tardes|Buenas noches/ },
  { path: "/tasks", heading: /Mis tareas/ },
  { path: "/inbox", heading: /Bandeja de entrada/ },
  { path: "/shipments", heading: /Embarques/ },
  { path: "/sales/quotations", heading: /Cotizaciones/ },
  { path: "/documents", heading: /Documentos/ },
  { path: "/payments/invoices", heading: /Facturas/ },
  { path: "/parties", heading: /Contrapartes/ },
  { path: "/approvals", heading: /Pendiente para ti/ },
  { path: "/reports", heading: /Informes/ },
  { path: "/settings", heading: /Configuración/ },
];

function base(): string {
  return process.env.E2E_BASE_URL ?? `http://localhost:${process.env.E2E_PORT ?? 3100}`;
}

async function spanish(page: Page) {
  const { hostname } = new URL(base());
  await page.context().addCookies(
    Object.entries({ ef_locale: "es", ef_demo_subject: "demo_owner" }).map(([name, value]) => ({ name, value, domain: hostname, path: "/" })),
  );
}

for (const width of [390, 1440]) {
  test.describe(`Spanish at ${width}px`, () => {
    test.use({ viewport: { width, height: width < 600 ? 844 : 900 } });
    // First visits compile routes on a dev server; give them room.
    test.describe.configure({ timeout: 90_000 });

    for (const route of ROUTES) {
      test(`${route.path} renders in Spanish without page scroll`, async ({ page }) => {
        await spanish(page);
        await page.goto(route.path, { waitUntil: "domcontentloaded" });
        await expect(page.locator("html")).toHaveAttribute("lang", "es");
        await expect(page.locator("main").first()).toContainText(route.heading, { timeout: 15_000 });
        // Settled layout (a split view may render its desktop skeleton for a frame before the phone layout).
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), { message: "no horizontal page scroll", timeout: 5_000 })
          .toBeLessThanOrEqual(1);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/es-${width}${route.path.replaceAll("/", "_") || "_home"}.png`, fullPage: false });
      });
    }
  });
}

test("the language picker switches the UI to Spanish", async ({ page }) => {
  const { hostname } = new URL(base());
  await page.context().addCookies([{ name: "ef_demo_subject", value: "demo_owner", domain: hostname, path: "/" }]);
  await page.goto("/settings/profile");
  const picker = page.getByRole("combobox", { name: "Language" }).first();
  await picker.selectOption("es");
  await expect(page.locator("html")).toHaveAttribute("lang", "es", { timeout: 15_000 });
  await expect(page.getByText("Idioma y región").first()).toBeVisible();
});
