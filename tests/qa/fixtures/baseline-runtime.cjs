/* eslint-disable @typescript-eslint/no-require-imports -- Exercises the production CommonJS native-loader boundary in an isolated process. */
// Isolate the native CommonJS boundary in a child process, without editing production code.
require("tsx/cjs");
const Module = require("node:module");
const originalLoad = Module._load;
Module._load = function (name, ...args) {
  if (name === "server-only") return {};
  return originalLoad.call(this, name, ...args);
};
const {
  runBaselineInference,
} = require("../../../src/lib/baseline/inference.ts");
const answers = [
  "Disagree",
  "Disagree",
  "Disagree",
  "Disagree",
  "Yes",
  "Yes",
  "Yes",
  "Yes",
];
(async () => {
  const result = await runBaselineInference(answers);
  const repeated = await runBaselineInference(answers);
  if (!["Beginner", "Intermediate"].includes(result.label))
    throw new Error("Unknown model label");
  if (
    !Number.isFinite(result.confidenceScore) ||
    result.confidenceScore < 0 ||
    result.confidenceScore > 1
  )
    throw new Error("Invalid confidence");
  if (
    result.label !== repeated.label ||
    result.confidenceScore !== repeated.confidenceScore
  )
    throw new Error("Non-deterministic repeat");
  console.log(
    JSON.stringify({
      label: result.label,
      confidenceScore: result.confidenceScore,
      inputName: result.inputName,
    }),
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
