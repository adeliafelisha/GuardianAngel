import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { expect, it } from "vitest";
it("QA-WB-004 loads the real ONNX model through production inference and reuses it", async () => {
  const { stdout } = await promisify(execFile)(
    process.execPath,
    ["tests/qa/fixtures/baseline-runtime.cjs"],
    { cwd: process.cwd(), timeout: 45000 },
  );
  expect(JSON.parse(stdout.trim())).toMatchObject({
    label: expect.stringMatching(/^(Beginner|Intermediate)$/),
    confidenceScore: expect.any(Number),
    inputName: "raw_input",
  });
}, 60000);
