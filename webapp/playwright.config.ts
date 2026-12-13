// Ende-til-ende-tester for flytene med dra-og-slipp og skjemaer (PRD §6,
// Testability). Appen bygges og startes på en egen port mot en egen
// datakatalog (data/e2e-runtime, slettes før hver kjøring), med seed-dataens
// dato — uavhengig av en eventuell .env.local.
import { defineConfig, devices } from "@playwright/test";

const PORT = 3210;

export default defineConfig({
  testDir: "./tests-e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  globalSetup: "./tests-e2e/global-setup.ts",
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "nb-NO",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobil", use: { ...devices["Pixel 7"] }, grep: /@mobil/ },
  ],
  webServer: {
    command: `npx next build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    timeout: 240_000,
    reuseExistingServer: false,
    env: {
      DATA_BACKEND: "",
      DATA_RUNTIME_DIR: "data/e2e-runtime",
      AS_OF_DATE: "",
      CLOCKIFY_API_KEY: "",
      TRIPLETEX_CONSUMER_TOKEN: "",
      ANTHROPIC_API_KEY: "",
    },
  },
});
