import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { expect, it } from "vitest";
it.each([
  ["missing-file", "tidak ditemukan"],
  ["session-failure", "QA runtime unavailable"],
  ["bad-contract", "tidak cocok"],
  ["missing-output", "tidak lengkap"],
  ["negative-label", "tidak valid"],
  ["fraction-label", "tidak valid"],
  ["unknown-label", "tidak dikenali"],
  ["empty-probabilities", "kosong"],
])(
  "QA ONNX rejects %s",
  async (mode, expected) => {
    const { stdout } = await promisify(execFile)(
      process.execPath,
      ["tests/qa/fixtures/baseline-negative.cjs", mode],
      { timeout: 30000 },
    );
    expect(JSON.parse(stdout.trim()).error).toContain(expected);
  },
  40000,
);
