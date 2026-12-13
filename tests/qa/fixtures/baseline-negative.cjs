/* eslint-disable @typescript-eslint/no-require-imports -- Isolated native-loader fault injection. */
require("tsx/cjs");
const Module = require("node:module"),
  original = Module._load,
  mode = process.argv[2];
const output = { label: { data: [0] }, probabilities: { data: [0.8, 0.2] } };
if (mode === "negative-label") output.label.data = [-1];
if (mode === "fraction-label") output.label.data = [0.5];
if (mode === "unknown-label") output.label.data = [99];
if (mode === "empty-probabilities") output.probabilities.data = [];
if (mode === "missing-output") delete output.label;
Module._load = function (name, ...args) {
  if (name === "server-only") return {};
  if (name === "fs" && mode === "missing-file") {
    const fs = original.call(this, name, ...args);
    return { ...fs, existsSync: () => false };
  }
  if (name === "onnxruntime-node")
    return {
      Tensor: class {
        constructor(type, data, dims) {
          if (
            type !== "string" ||
            data.length !== 8 ||
            dims.join(",") !== "1,8"
          )
            throw Error("tensor contract violated");
        }
      },
      InferenceSession: {
        create: async () => {
          if (mode === "session-failure") throw Error("QA runtime unavailable");
          return {
            outputNames:
              mode === "bad-contract" ? ["other"] : ["label", "probabilities"],
            run: async () => output,
          };
        },
      },
    };
  return original.call(this, name, ...args);
};
const {
  runBaselineInference,
} = require("../../../src/lib/baseline/inference.ts");
runBaselineInference([
  "Disagree",
  "Disagree",
  "Disagree",
  "Disagree",
  "Yes",
  "Yes",
  "Yes",
  "Yes",
])
  .then(() => {
    console.error("Expected failure did not occur");
    process.exitCode = 1;
  })
  .catch((error) => console.log(JSON.stringify({ error: error.message })));
