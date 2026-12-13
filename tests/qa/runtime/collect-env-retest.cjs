/* eslint-disable @typescript-eslint/no-require-imports -- Aggregate explicit environment retest reports. */
const fs = require("node:fs"),
  path = require("node:path");
const root = path.resolve(__dirname, "../../.."),
  folder = path.join(root, "docs/qa-retests/2026-12-01");
const read = (name) =>
  JSON.parse(fs.readFileSync(path.join(folder, name), "utf8"));
const unit = read("unit-result.json"),
  database = read("postgres-result.json"),
  ai = read("ai-result.json"),
  payment = read("payment-result.json"),
  role = read("role-result.json");
function sanitize(value) {
  if (typeof value === "string")
    return value.replace(
      /better-auth\.session_token=[^\s"']+/g,
      "better-auth.session_token=[REDACTED]",
    );
  if (Array.isArray(value)) return value.map(sanitize);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, sanitize(v)]),
    );
  return value;
}
fs.writeFileSync(
  path.join(folder, "role-result.json"),
  JSON.stringify(sanitize(role), null, 2),
);
const conf = require("dotenv").parse(fs.readFileSync(path.join(root, ".env")));
const failed = [];
for (const suite of unit.testResults)
  for (const a of suite.assertionResults || [])
    if (a.status !== "passed")
      failed.push({
        file: path.relative(root, suite.name),
        test: a.fullName,
        status: a.status,
      });
const summary = {
  date: "2026-12-01",
  model: conf.LLM_MODEL || "default",
  productCodeChanged: false,
  unit: {
    total: unit.numTotalTests,
    passed: unit.numPassedTests,
    failed: unit.numFailedTests,
  },
  database: {
    total: database.numTotalTests,
    passed: database.numPassedTests,
    failed: database.numFailedTests,
  },
  ai: {
    total: ai.results.length,
    passed: ai.results.filter((r) => r.status === "PASS").length,
  },
  payment: {
    total: payment.results.length,
    passed: payment.results.filter((r) => r.status === "PASS").length,
  },
  targetedRole: {
    total: 1,
    passed: role.stats.expected,
    failed: role.stats.unexpected,
  },
  unitFailures: failed,
  note: "Live AI and sandbox payment load the updated .env. Database and targeted role tests use the isolated QA environment; no application database or production account is mutated. Full browser matrix and coverage were not rerun in this retest.",
};
fs.writeFileSync(
  path.join(folder, "summary.json"),
  JSON.stringify(summary, null, 2),
);
console.log(JSON.stringify(summary));
const md = `# Retest Setelah Pembaruan Environment\n\nTanggal: 1 Desember 2026. Model: ${summary.model}. Kode produk tidak diubah.\n\n| Scope | Hasil |\n|---|---|\n| AI live, lima pesan sintetis | ${summary.ai.passed}/${summary.ai.total} PASS |\n| Midtrans sandbox | ${summary.payment.passed}/${summary.payment.total} PASS |\n| Unit/service/component | ${summary.unit.passed}/${summary.unit.total} PASS; ${summary.unit.failed} FAIL |\n| PostgreSQL QA nyata | ${summary.database.passed}/${summary.database.total} PASS; ${summary.database.failed} FAIL |\n| Targeted role regression | ${summary.targetedRole.passed}/1 PASS; ${summary.targetedRole.failed} FAIL |\n\n## Masalah yang Tetap Terbuka\n\n| ID | Lokasi | Penyebab / hasil |\n|---|---|---|\n| QA-DEF-001 | src/lib/auth.ts:161 dan :171 | Field privilege masih dapat dikirim lewat update profil; User mengakses admin 200, expected 403. |\n| QA-DEF-002 | src/lib/mood/service.ts:29 | Pemeriksaan hari dan penyimpanan belum atomik; 8 request membuat 8 log. |\n| QA-DEF-003 | src/lib/diary/brave-choice-service.ts:192 | Count kuota dan create terpisah; total 12 melebihi batas 5. |\n| QA-DEF-004 | src/lib/insight/service.ts:53 | Regex format belum memvalidasi tanggal kalender; lihat unit-result.json. |\n\nQA-ENV-001 tidak muncul lagi pada model baru: kelima klasifikasi acuan cocok. Ini hanya smoke dataset kecil, bukan akurasi umum. Pengujian provider settlement simulator, positive Google OAuth dan human review tidak dicakup retest ini. Laporan planning 24 November adalah snapshot historis; gunakan hasil bertanggal ini untuk perubahan environment. Perbaikan produk belum dilakukan, sesuai permintaan retest dahulu.\n`;
const fixtureNote = failed.some((row) =>
  row.file
    .replaceAll("\\", "/")
    .endsWith("tests/features/insight-page.test.tsx"),
)
  ? '\n## Temuan Tambahan pada Script Test\n\nQA-TEST-001: tests/features/insight-page.test.tsx:154 memakai today, yesterday, dan today-2 untuk asumsi statistik bulan ini 5/2/3.3. Pada 1 Desember, dua catatan fixture masuk November; UI menampilkan beberapa nilai 5/5 dan getByText("5/5") menjadi ambigu. Perlu verifikasi/fiksasi clock fixture atau expectation yang mengikuti filter bulan, bukan mengubah FE untuk mengikuti asumsi test. Belum diperbaiki pada tahap retest.\n'
  : "";
fs.writeFileSync(path.join(folder, "README.md"), md + fixtureNote);
