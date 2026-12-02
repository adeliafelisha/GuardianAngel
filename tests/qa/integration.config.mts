import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Separate entry point: never falls back to DATABASE_URL from the application.
const raw = process.env.QA_DATABASE_URL;
if (!raw)
  throw new Error(
    "Set QA_DATABASE_URL to a disposable local PostgreSQL database.",
  );
const url = new URL(raw);
if (
  !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
  !/^\/(?:qa_|test_)[a-z0-9_]+$/i.test(url.pathname)
) {
  throw new Error(
    "QA database must be local and its name must start with qa_ or test_.",
  );
}
if (process.env.QA_ALLOW_DB_WRITES !== "YES")
  throw new Error("Set QA_ALLOW_DB_WRITES=YES for disposable QA fixtures.");
process.env.DATABASE_URL = raw;
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("../../src", import.meta.url)),
      "server-only": fileURLToPath(
        new URL("../../__mocks__/server-only.ts", import.meta.url),
      ),
    },
  },
  test: {
    include: ["tests/qa/integration/**/*.integration.ts"],
    fileParallelism: false,
    maxWorkers: 1,
    testTimeout: 20000,
    hookTimeout: 20000,
    coverage: { enabled: false },
  },
});
