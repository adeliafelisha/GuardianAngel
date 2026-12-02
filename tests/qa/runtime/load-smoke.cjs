/* eslint-disable @typescript-eslint/no-require-imports -- Standalone local measurement fixture. */
const fs = require("node:fs");
const { performance } = require("node:perf_hooks");
const base = process.env.QA_BASE_URL;
if (!base || !["localhost", "127.0.0.1"].includes(new URL(base).hostname))
  throw Error("Local QA_BASE_URL required");
(async () => {
  await fetch(base + "/api/auth/get-session");
  const measurements = [],
    errors = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      while (next < 50) {
        const id = next++;
        const start = performance.now();
        try {
          const r = await fetch(base + "/api/auth/get-session");
          await r.text();
          measurements.push(performance.now() - start);
          if (r.status !== 200) errors.push({ id, status: r.status });
        } catch (error) {
          errors.push({ id, error: error.message });
        }
      }
    }),
  );
  measurements.sort((a, b) => a - b);
  const result = {
    scope:
      "Local warm auth/session GET only, not production SLA or load capacity",
    requests: 50,
    concurrency: 5,
    completed: measurements.length,
    errors,
    p50Ms: Math.round(measurements[Math.floor(measurements.length * 0.5)] || 0),
    p95Ms: Math.round(
      measurements[Math.floor(measurements.length * 0.95)] || 0,
    ),
    status: errors.length ? "FAIL" : "PASS",
  };
  fs.writeFileSync("docs/qa-load-result.json", JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
