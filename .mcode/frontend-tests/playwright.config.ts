import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  timeout: 30000,
  retries: 1,
  workers: 1, // tests share one API database
  use: {
    baseURL: "http://localhost:4200",
    headless: true,
    screenshot: "on",
    video: "off",
    trace: "retain-on-failure",
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
  },
  reporter: [
    ["list"],
    ["json", { outputFile: process.env.MCODE_DIR ? `${process.env.MCODE_DIR}/fe_testing/playwright-results.json` : "playwright-results.json" }],
  ],
});
