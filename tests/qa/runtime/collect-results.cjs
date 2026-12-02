/* eslint-disable @typescript-eslint/no-require-imports -- Standalone QA result aggregation. */
const fs = require("node:fs"),
  path = require("node:path");
const root = path.resolve(__dirname, "../../..");
function read(file) {
  const full = path.join(root, file);
  return fs.existsSync(full) ? JSON.parse(fs.readFileSync(full, "utf8")) : null;
}
function sanitize(value) {
  if (typeof value === "string")
    return value
      .replace(
        /better-auth\.session_token=[^\s"']+/g,
        "better-auth.session_token=[REDACTED]",
      )
      .replace(/([?&](?:token|code)=)[^&\s"<>]+/g, "$1[REDACTED]");
  if (Array.isArray(value)) return value.map(sanitize);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, sanitize(v)]),
    );
  return value;
}
const unit = read("docs/qa-current-test-result.json"),
  db = read("docs/qa-postgres-result.json");
const latest = new Map();
for (const file of [
  "docs/qa-browser-result.json",
  "docs/qa-browser-retest.json",
]) {
  const report = read(file);
  if (!report) continue;
  function visit(s) {
    for (const spec of s.specs || [])
      for (const test of spec.tests || []) {
        const result = (test.results || []).at(-1) || {};
        latest.set([s.file, spec.title, test.projectName].join("|"), {
          title: spec.title,
          project: test.projectName,
          status: result.status,
        });
      }
    for (const child of s.suites || []) visit(child);
  }
  for (const s of report.suites || []) visit(s);
  fs.writeFileSync(
    path.join(root, file),
    JSON.stringify(sanitize(report), null, 2),
  );
}
const count = (rows) =>
  rows.reduce((a, r) => ((a[r.status] = (a[r.status] || 0) + 1), a), {});
const coverage = read("coverage/coverage-summary.json");
if (coverage)
  fs.writeFileSync(
    path.join(root, "docs/qa-coverage-summary.json"),
    JSON.stringify(
      {
        scope: "vitest.config.mts selected includes, not whole src",
        total: coverage.total,
      },
      null,
      2,
    ),
  );
const summary = {
  baseline: "dev 0e74c165b0afca856bbf2ba5e2486c3ceee9920f",
  unit: {
    total: unit.numTotalTests,
    passed: unit.numPassedTests,
    failed: unit.numFailedTests,
    qaCases: unit.testResults
      .filter((s) => s.name.replaceAll("\\", "/").includes("/tests/qa/"))
      .reduce((n, s) => n + s.assertionResults.length, 0),
  },
  database: {
    total: db.numTotalTests,
    passed: db.numPassedTests,
    failed: db.numFailedTests,
  },
  browserAfterRetest: { total: latest.size, ...count([...latest.values()]) },
  coverage: coverage?.total,
  externalReadiness: "BLOCKED_BY_PRODUCT_DEFECTS_AND_LIVE_MODEL_CONFIGURATION",
};
fs.writeFileSync(
  path.join(root, "docs/qa-execution-summary.json"),
  JSON.stringify(summary, null, 2),
);
console.log(JSON.stringify(summary));
