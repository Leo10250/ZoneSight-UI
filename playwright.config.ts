import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  testIgnore: ["**/pages.spec.ts", "**/contract.spec.ts"],
  use: {
    baseURL: "http://127.0.0.1:5517",
    launchOptions: { executablePath: process.env.CHROME_PATH },
    trace: "retain-on-failure",
  },
});
