import { defineConfig } from "@playwright/test";

const dashboard = "http://127.0.0.1:15519";
const api = "http://127.0.0.1:18588";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/contract.spec.ts",
  webServer: [
    {
      cwd: "../ZoneSight-API",
      command: "python -m tools.dashboard_fixture",
      url: api + "/session",
      reuseExistingServer: false,
    },
    {
      command: "npm run dev -- --host 127.0.0.1 --port 15519 --strictPort",
      env: { VITE_API_BASE_URL: api },
      url: dashboard,
      reuseExistingServer: false,
    },
  ],
  use: {
    baseURL: dashboard,
    launchOptions: { executablePath: process.env.CHROME_PATH },
  },
});
