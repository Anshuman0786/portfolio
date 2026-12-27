import { defineConfig, devices } from "@playwright/test";

// Tests run against the production build (prerendered HTML + hydration), like the real deploy.
export default defineConfig({
  testDir: "tests",
  testMatch: "*.spec.js", // tests/unit/*.test.mjs run under node --test
  timeout: 45_000,
  fullyParallel: true,
  reporter: [["list"]],
  use: { baseURL: "http://127.0.0.1:4173", ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
  webServer: { command: "npx vite preview --port 4173 --strictPort --host 127.0.0.1", url: "http://127.0.0.1:4173", reuseExistingServer: true },
});
