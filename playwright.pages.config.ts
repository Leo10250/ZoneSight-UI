import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/pages.spec.ts",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:5518/ZoneSight-UI/",
    launchOptions: {
      executablePath: process.env.CHROME_PATH,
      args: [
        "--use-fake-ui-for-media-stream",
        "--use-fake-device-for-media-stream",
        "--enable-unsafe-swiftshader",
      ],
    },
    trace: "retain-on-failure",
  },
});
