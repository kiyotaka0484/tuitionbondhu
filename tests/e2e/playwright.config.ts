import { defineConfig, devices } from "@playwright/test";

const WEB_URL = process.env.E2E_WEB_URL ?? "http://127.0.0.1:5173";
const API_URL = process.env.E2E_API_URL ?? "http://127.0.0.1:4000";
const TEST_DATABASE = process.env.E2E_DATABASE_URL ?? "postgresql://tuitionbondhu@127.0.0.1:55432/tuitionbondhu_test?schema=public";

export default defineConfig({
  testDir: ".",
  globalSetup: "./global-setup.ts",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: WEB_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
    locale: "en-BD",
    timezoneId: "Asia/Dhaka",
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 } },
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 5"] },
      testMatch: /mobile\.spec\.ts/,
    },
  ],
  webServer: [
    {
      command: "npm run dev:api",
      cwd: "..",
      url: `${API_URL}/api/v1/health`,
      reuseExistingServer: true,
      timeout: 120_000,
      env: {
        NODE_ENV: "test",
        DATABASE_URL: TEST_DATABASE,
        SESSION_SECRET: process.env.E2E_SESSION_SECRET ?? "test-session-secret-value-that-is-long-enough",
        TOKEN_PEPPER: process.env.E2E_TOKEN_PEPPER ?? "test-token-pepper-value",
        ALLOW_DEMO_SEED: "true",
      },
    },
    {
      command: "npm run dev:web",
      cwd: "..",
      url: WEB_URL,
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
});
