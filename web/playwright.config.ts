import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:8143";

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  reporter: "list",
  use: {
    baseURL,
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
  },
  webServer: {
    command: "python ../run.py --temporary --port 8143",
    url: baseURL + "/api/health",
    reuseExistingServer: false,
    gracefulShutdown: { signal: "SIGINT", timeout: 8000 },
    timeout: 60000,
  },
});
