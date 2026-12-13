import { defineConfig, devices } from "@playwright/test";
import { resolve } from "node:path";
const baseURL = process.env.QA_BASE_URL;
if (!baseURL)
  throw new Error(
    "Set QA_BASE_URL to an already-running isolated local QA application.",
  );
if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(baseURL).hostname))
  throw new Error(
    "QA browser suite is restricted to a local test application.",
  );
if (process.env.QA_ALLOW_DB_WRITES !== "YES")
  throw new Error(
    "Use an isolated QA application and set QA_ALLOW_DB_WRITES=YES.",
  );
export default defineConfig({
  testDir: "./browser",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 180000,
  outputDir: resolve(process.cwd(), "test-results/qa/artifacts"),
  reporter: [
    ["list"],
    [
      "html",
      {
        outputFolder: resolve(process.cwd(), "test-results/qa/report"),
        open: "never",
      },
    ],
  ],
  use: { baseURL, trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [
    { name: "qa-chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "qa-webkit", use: { ...devices["Desktop Safari"] } },
    { name: "qa-mobile", use: { ...devices["Pixel 7"] } },
  ],
});
