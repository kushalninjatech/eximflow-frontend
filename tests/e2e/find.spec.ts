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
  await page.goto("/settings/company");
  await expect(page.getByRole("heading", { level: 1, name: "Company" })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("Base currency").first()).toBeVisible();
  await findBar(page, "currency", "find-settings-company");
});

// EXP-0409's bill of lading draft (synthetic fixture id, as in documents.spec.ts).
const BL_DRAFT_0409 = "61413d6d-fe7d-4ce2-8dc6-2283b58e8d50";

test("⌘F opens the find bar on a document", async ({ page }) => {
  await page.goto(`/documents/${BL_DRAFT_0409}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 60_000 });
  // Below 1024 px the viewer shows one pane at a time: open the extracted fields.
  if ((page.viewportSize()?.width ?? 1440) < 1024) await page.getByRole("tab", { name: "Details" }).click();
  await expect(page.locator("main").getByText(/Hamburg/).first()).toBeVisible();
  // The find bar searches the page body (<main>); the extracted fields name the discharge port more than once.
  await findBar(page, "Hamburg", "find-document");
});

test("⌘F focuses a list page's own search field", async ({ page }) => {
  await page.goto("/parties");
  const search = page.getByRole("searchbox").first();
  await expect(search).toBeVisible({ timeout: 60_000 });
  await page.keyboard.press("ControlOrMeta+f");
  await expect(search).toBeFocused();
  await expect(page.getByRole("search", { name: "Find on this page" })).toHaveCount(0);
});
