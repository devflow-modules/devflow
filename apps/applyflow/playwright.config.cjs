const { defineConfig, devices } = require("@playwright/test");

const E2E_SECRET = process.env.APPLYFLOW_E2E_SECRET || "applyflow-e2e-local-only-secret";
const baseURL =
  process.env.E2E_APPLYFLOW_BASE_URL?.trim() ||
  process.env.E2E_BASE_URL?.trim() ||
  "http://127.0.0.1:3011";

function assertSafeBaseUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`E2E refused invalid base URL`);
  }
  const host = parsed.hostname;
  const allowed = host === "127.0.0.1" || host === "localhost";
  if (!allowed) {
    throw new Error(`E2E refused non-local host: ${host}`);
  }
  if (host.includes("supabase") || url.includes("qygwhuwvilkekfkgoizb")) {
    throw new Error("E2E refused production Supabase host");
  }
}

assertSafeBaseUrl(baseURL);

const LOCAL_DATABASE_URL =
  "postgresql://applyflow:applyflow_local_dev@127.0.0.1:5434/applyflow";
process.env.DATABASE_URL = LOCAL_DATABASE_URL;
process.env.DIRECT_URL = LOCAL_DATABASE_URL;
process.env.APPLYFLOW_DB_TARGET = "local";
process.env.APPLYFLOW_THEIRSTACK_ENABLED = "false";
process.env.THEIRSTACK_API_KEY = "should-not-be-used";
delete process.env.OPENAI_API_KEY;
delete process.env.NANGO_SECRET_KEY;
delete process.env.STRIPE_SECRET_KEY;

const useLocalWebServer =
  (baseURL.includes("127.0.0.1") || baseURL.includes("localhost")) &&
  process.env.PLAYWRIGHT_SKIP_WEBSERVER !== "1";

module.exports = defineConfig({
  testDir: "./tests/e2e",
  testIgnore: "**/v2-cloud-*.spec.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 120_000,
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  ...(useLocalWebServer
    ? {
        webServer: {
          command: "pnpm exec next dev -H 127.0.0.1 -p 3011 --webpack",
          cwd: __dirname,
          url: "http://127.0.0.1:3011",
          reuseExistingServer: false,
          timeout: 180_000,
          env: {
            ...process.env,
            APPLYFLOW_E2E: "1",
            APPLYFLOW_E2E_SECRET: E2E_SECRET,
            APPLYFLOW_E2E_PROVIDER_FIXTURES: "1",
            APPLYFLOW_E2E_IGNORE_SUPABASE: "1",
            // Keep TheirStack fail-safe ON for closed-beta E2E without marking runtime as hosted
            // (hosted VERCEL_ENV breaks Origin allowlist without NEXT_PUBLIC_APPLYFLOW_URL).
            DATABASE_URL: "postgresql://applyflow:applyflow_local_dev@127.0.0.1:5434/applyflow",
            DIRECT_URL: "postgresql://applyflow:applyflow_local_dev@127.0.0.1:5434/applyflow",
            APPLYFLOW_DB_TARGET: "local",
            APPLYFLOW_THEIRSTACK_ENABLED: "false",
            APPLYFLOW_PERSISTENCE_V2: "false",
            NODE_ENV: "development",
            THEIRSTACK_API_KEY: "should-not-be-used",
            OPENAI_API_KEY: "",
            NANGO_SECRET_KEY: "",
            STRIPE_SECRET_KEY: "",
            NEXT_PUBLIC_SUPABASE_URL: "",
            NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
            NEXT_PUBLIC_APPLYFLOW_URL: "http://127.0.0.1:3011",
          },
        },
      }
    : {}),
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
