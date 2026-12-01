import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3100);
/** Point at an already-running server (e.g. `pnpm dev`) to skip the build. */
const external = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: external ?? `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: external
    ? undefined
    : {
      command: `pnpm build && pnpm start -p ${PORT}`,
      url: `http://localhost:${PORT}`,
      // Always test a fresh build; a server left on this port may be stale.
      reuseExistingServer: false,
      timeout: 240_000,
      // Same latency as `pnpm dev` (.env.example) so loading and streaming states are exercised.
      env: { NEXT_PUBLIC_API_MODE: "mock", NEXT_PUBLIC_MOCK_LATENCY_MS: "250" },
    },
});
