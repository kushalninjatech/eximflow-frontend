import { test } from "@playwright/test";
import { api, expect, signIn } from "./support";

/**
 * The http project works end to end: a production build in http mode, signed in with the demo cookies, reads the
 * seeded backend. The base every write-path spec builds on.
 */
test("the Meridian owner sees a seeded party on /parties", async ({ page }) => {
  const seeded = "Al Noor Foodstuff";
  // Arrange/assert through the API: the demo seed is there.
  const found = await api("meridian", "owner").get("/parties", { query: { q: "Al Noor" } });
  const rows = "items" in found ? found.items : [];
  expect(rows.map((p) => p.display_name || p.legal_name)).toContain(seeded);

  await signIn(page, { workspace: "meridian", person: "owner" });
  await page.goto("/parties");
  await expect(page.getByRole("heading", { level: 1, name: "Parties" })).toBeVisible();
  await page.getByRole("searchbox").first().fill("Al Noor");
  await expect(page.getByText(seeded, { exact: true }).first()).toBeVisible();
});
