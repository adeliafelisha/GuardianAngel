import fs from "node:fs";
import path from "node:path";

const source = path.resolve("test-results/qa");
const target = path.resolve("docs/qa-retests/2026-12-02");
fs.mkdirSync(target, { recursive: true });
const read = (name) =>
  JSON.parse(fs.readFileSync(path.join(source, name), "utf8"));
const write = (name, data) =>
  fs.writeFileSync(
    path.join(target, name),
    JSON.stringify(data, null, 2) + "\n",
  );

function vitest(name) {
  const report = read(name);
  return {
    passed: report.numPassedTests,
    failed: report.numFailedTests,
    total: report.numTotalTests,
    cases: report.testResults.flatMap((file) =>
      file.assertionResults.map((test) => ({
        file: path.relative(process.cwd(), file.name).replaceAll("\\", "/"),
        name: test.fullName,
        status: test.status,
      })),
    ),
  };
}

const browser = read("fix-browser.json");
function cases(suite, parents = []) {
  const titles = [...parents, suite.title].filter(Boolean);
  return [
    ...(suite.specs || []).flatMap((spec) =>
      spec.tests.map((test) => ({
        file: spec.file,
        name: [...titles, spec.title].join(" > "),
        project: test.projectName,
        status: test.status,
        results: test.results.map((result) => ({
          status: result.status,
          duration: result.duration,
        })),
      })),
    ),
    ...(suite.suites || []).flatMap((child) => cases(child, titles)),
  ];
}
// Export case outcomes only: no session cookies, request bodies, trace or provider data.
const reports = {
  unit: vitest("fix-unit.json"),
  postgres: vitest("fix-postgres.json"),
  browser: {
    passed: browser.stats.expected,
    failed: browser.stats.unexpected,
    skipped: browser.stats.skipped,
    flaky: browser.stats.flaky,
    cases: browser.suites.flatMap((suite) => cases(suite)),
  },
};
for (const [name, result] of Object.entries(reports))
  write(`${name}-result.json`, result);
write("summary.json", {
  date: "2026-12-02",
  timezone: "Asia/Jakarta",
  scope: "Post-fix local QA; live providers not rerun",
  results: Object.fromEntries(
    Object.entries(reports).map(([name, result]) => [
      name,
      {
        passed: result.passed,
        failed: result.failed,
        total: result.total ?? result.cases.length,
      },
    ]),
  ),
});
console.log(
  JSON.stringify(
    Object.fromEntries(
      Object.entries(reports).map(([name, result]) => [
        name,
        { passed: result.passed, failed: result.failed },
      ]),
    ),
  ),
);
