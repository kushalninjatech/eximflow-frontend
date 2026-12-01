import { expect as baseExpect, test, type Page } from "@playwright/test";

// The shared dev server can be slow to compile on first hit; be patient rather than flaky.
const expect = baseExpect.configure({ timeout: 30_000 });
test.describe.configure({ timeout: 180_000 });

const shot = (name: string) => `tests/e2e/.screens/${name}-${test.info().project.name}.png`;

/** ⌘F on a page without its own search field: find bar opens, counts matches, Enter steps, Esc closes. */
async function findBar(page: Page, query: string, name: string) {
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+f");
  const bar = page.getByRole("search", { name: "Find on this page" });
  const input = bar.getByRole("textbox", { name: "Find on this page" });
  await expect(input).toBeFocused();
  await input.fill(query);
  const status = bar.locator("[aria-live]");
  await expect(status).toHaveText(/^1 of \d+$/);
  const n = Number((await status.textContent())!.split(" of ")[1]);
  expect(n).toBeGreaterThan(0);
  await input.press("Enter");
  await expect(status).toHaveText(`${n > 1 ? 2 : 1} of ${n}`);
  await input.press("Shift+Enter");
  await expect(status).toHaveText(`1 of ${n}`);
  await page.screenshot({ path: shot(name) });
  await input.fill("zzqqxx not on this page");
  await expect(status).toHaveText("No matches");
  await input.press("Escape");
  await expect(bar).toHaveCount(0);
}

test("⌘F opens the find bar on Settings · Company", async ({ page }) => {
  await page.goto("/settings?tab=company");
  await expect(page.getByRole("tabpanel", { name: "Company" })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("Base currency").first()).toBeVisible();
  await findBar(page, "currency", "find-settings-company");
});

test("⌘F opens the find bar on a document", async ({ page }) => {
  await page.goto("/documents/doc-bl-0409");
  await expect(page.getByText("EXP-0409").first()).toBeVisible({ timeout: 60_000 });
  await findBar(page, "EXP-0409", "find-document");
});

test("⌘F focuses the page's own search field on Integrations", async ({ page }) => {
  await page.goto("/integrations");
  await expect(page.getByRole("heading", { name: "Gmail" })).toBeVisible({ timeout: 60_000 });
  await page.keyboard.press("ControlOrMeta+f");
  await expect(page.getByRole("searchbox", { name: "Search integrations" })).toBeFocused();
  await expect(page.getByRole("search", { name: "Find on this page" })).toHaveCount(0);
});
