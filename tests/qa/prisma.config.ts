import { defineConfig } from "prisma/config";
const url = process.env.QA_DATABASE_URL;
if (
  !url ||
  !["localhost", "127.0.0.1"].includes(new URL(url).hostname) ||
  !/^\/(qa_|test_)/.test(new URL(url).pathname)
) {
  throw new Error(
    "Explicit local QA_DATABASE_URL required; application .env is not loaded.",
  );
}
export default defineConfig({
  schema: "../../prisma/schema.prisma",
  datasource: { url },
});
