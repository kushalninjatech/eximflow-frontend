import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);
/** Point at an already-running server (e.g. `pnpm dev`) to skip the build. */
const external = process.env.E2E_BASE_URL;

/**
 * Projects: `desktop` and `phone` run by default (`pnpm e2e`). The responsive matrix (plan: iPad portrait and
 * landscape, monitor, TV) runs with `pnpm e2e:matrix` or `--project=<name>`.
 */
const desktop = { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } };
const phone = { name: "phone", use: { ...devices["Pixel 7"] } };
const matrix = [
  { name: "tablet-portrait", use: { ...devices["Desktop Chrome"], viewport: { width: 768, height: 1024 }, hasTouch: true } },
  { name: "tablet-landscape", use: { ...devices["Desktop Chrome"], viewport: { width: 1024, height: 768 }, hasTouch: true } },
  { name: "monitor", use: { ...devices["Desktop Chrome"], viewport: { width: 1920, height: 1080 } } },
  { name: "tv", use: { ...devices["Desktop Chrome"], viewport: { width: 2560, height: 1440 } } },
];

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: external ?? `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [desktop, phone, ...matrix],
  webServer: external
    ? undefined
    : {
        command: `pnpm build && pnpm start -p ${PORT}`,
        url: `http://localhost:${PORT}`,
        // Always test a fresh build; a server left on this port may be stale.
        reuseExistingServer: false,
        timeout: 240_000,
        // Same latency as `pnpm dev` (.env.example) so loading and streaming states are exercised.
        // The component catalogue and pattern demos (/ui, app/(dev)) are only routed in a production build that opts in;
        // f0-ui.spec and patterns.spec test them.
        env: { NEXT_PUBLIC_API_MODE: "mock", NEXT_PUBLIC_MOCK_LATENCY_MS: "250", NEXT_PUBLIC_DEV_CATALOGUE: "1" },
      },
});
