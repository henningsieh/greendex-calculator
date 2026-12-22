import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";

import { defineConfig, devices } from "@playwright/test";

// Live staging story for Nils. The mailbox environment comes from the app's
// ignored .env; the target app is the deployed staging URL by default.
const envPath = new URL("../.env", import.meta.url);
if (existsSync(envPath)) loadEnvFile(envPath);

const baseURL =
  process.env.NILS_HAPPYPATH_BASE_URL ?? "https://cost-tracker.apps.sieh.org";

export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.ts",
  fullyParallel: false,
  forbidOnly: true,
  retries: 0,
  workers: 1,
  timeout: 900_000,
  expect: { timeout: 20_000 },
  reporter: [["list"]],
  use: {
    baseURL,
    storageState: { cookies: [], origins: [] },
    actionTimeout: 30_000,
    navigationTimeout: 60_000,
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
