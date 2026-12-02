"""Build current QA planning from dated sanitized execution evidence."""
import json
from collections import Counter
from pathlib import Path
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

ROOT = Path(__file__).resolve().parents[3]
LATEST = "docs/qa-retests/2026-12-02/"
def read(name): return json.loads((ROOT / name).read_text(encoding="utf-8"))
def write(name, value):
    (ROOT / name).write_text(json.dumps(value, indent=2, ensure_ascii=True) + "\n", encoding="utf-8")

catalog = read("docs/qa-case-catalog.json")
fixed = {
    "QA-BB-010": "Mood race: 8 concurrent requests; exactly 1 success, 7 already-submitted business errors, 1 log.",
    "QA-BB-019": "Quiz race: 4 initial logs + 8 concurrent calls; exactly 1 success, 7 quota errors, total 5.",
    "QA-BB-025": "Calendar and leap-year contracts pass; premium Insight pipeline passes in 3 browser projects.",
    "QA-BB-027": "User remains 403 after privilege input; DB unchanged; ordinary profile edits and admin actions pass.",
    "QA-WB-003": "Quiz engine branches and real PostgreSQL concurrent quota invariant pass.",
    "QA-WB-005": "Server-owned field configuration, SMTP signup/reset, session and privilege regression pass.",
    "QA-WB-006": "Insight service and calendar branches pass, including leap years and impossible month/day.",
    "QA-WB-011": "Mood service/API and PostgreSQL concurrent invariant pass with per-user row lock.",
}
for c in catalog["cases"]:
    if c["id"] in fixed:
        c["status"] = "PASS"
        c["evidence"] = fixed[c["id"]] + " Retest: docs/qa-retests/2026-12-02/"
    if c["id"] in ["QA-BB-017", "QA-BB-018", "QA-BB-026", "QA-WB-008"]:
        c["evidence"] = "Local safety/privacy branches pass; live AI smoke 5/5 on 1 December. Human review and larger dataset remain separate."
        if c["id"] == "QA-BB-018": c["status"] = "PARTIAL"
catalog["date"] = "2026-12-02"
catalog["note"] = "Current local scope after uncommitted BE fixes. PASS is not exhaustive QA; PARTIAL variations remain."
write("docs/qa-case-catalog.json", catalog)
unit, db, browser = [read(LATEST + name + "-result.json") for name in ["unit", "postgres", "browser"]]
write("docs/qa-execution-summary.json", {
    **read(LATEST + "summary.json"), "baseline": catalog["baseline"],
    "implementation": "dev working tree after fixes, not a new committed SHA",
    "catalogStatus": dict(Counter(c["status"] for c in catalog["cases"])),
    "externalReadiness": "LOCAL_REGRESSION_PASSED_EXTERNAL_PLANNED_NOT_PRODUCTION_SIGNOFF",
    "providers": {"date": "2026-12-01", "aiPassed": 5, "aiTotal": 5, "paymentPassed": 4, "paymentTotal": 4},
    "coverage": {"date": "2026-11-24", "note": "Historical; not rerun after fixes", "source": "docs/qa-coverage-summary.json"},
    "remaining": ["PARTIAL variations", "Positive Google OAuth", "Provider settlement", "Human AI review", "External sessions and stakeholder acceptance"],
})

d = Document()
s = d.sections[0]
s.left_margin = s.right_margin = Inches(.65)
s.top_margin = s.bottom_margin = Inches(.65)
for style in ["Normal", "Title", "Heading 1", "Heading 2"]:
    d.styles[style].font.name = "Calibri"
    d.styles[style].font.color.rgb = RGBColor(0, 0, 0)
    for border in d.styles[style].element.xpath(".//w:pBdr"):
        border.getparent().remove(border)
d.styles["Normal"].font.size = Pt(10)
d.styles["Normal"].paragraph_format.space_after = Pt(5)
def p(text): d.add_paragraph(text)
def h(text, level=1): d.add_heading(text, level)
def table(headers, rows, widths):
    t = d.add_table(rows=1, cols=len(headers)); t.style = "Table Grid"; t.autofit = False
    for col, width in zip(t.columns, widths): col.width = Inches(width)
    for cell, text in zip(t.rows[0].cells, headers): cell.text = str(text)
    t.rows[0]._tr.get_or_add_trPr().append(OxmlElement("w:tblHeader"))
    for row in rows:
        for cell, text in zip(t.add_row().cells, row): cell.text = str(text)
    for i, row in enumerate(t.rows):
        row._tr.get_or_add_trPr().append(OxmlElement("w:cantSplit"))
        for cell, width in zip(row.cells, widths):
            cell.width = Inches(width)
            sh = OxmlElement("w:shd"); sh.set(qn("w:fill"), "DDEBF7" if i == 0 else "FFFFFF")
            cell._tc.get_or_add_tcPr().append(sh)
            for para in cell.paragraphs:
                para.paragraph_format.space_after = Pt(5)
                for run in para.runs: run.font.size = Pt(9)
    p("")

h("Testing Planning dan Hasil QA TemanTumbuh", 0)
p("Pembaruan 2 Desember 2026 | dev working tree setelah perbaikan | baseline 0e74c165b0afca856bbf2ba5e2486c3ceee9920f")
p("Dokumen memetakan 36 kelompok black box dan 15 white box beserta desain, bukti dan sisa planning. Empat defect BE dan satu fixture UI selesai diperbaiki. Suite otomatis lokal lulus; PARTIAL katalog tetap dipertahankan. Ini bukan sign-off produksi atau penerimaan stakeholder.")
h("1 Ringkasan Eksekusi")
table(["Pengujian", "Lulus", "Gagal", "Tanggal dan scope"], [
    ("Unit service API component", unit["passed"], unit["failed"], "2 Desember; 766 total"),
    ("Integrasi PostgreSQL", db["passed"], db["failed"], "2 Desember; disposable lokal"),
    ("Browser authenticated", browser["passed"], browser["failed"], "2 Desember; Chromium, WebKit, mobile; 0 skipped/flaky"),
    ("AI live smoke", 5, 0, "1 Desember; lima pesan sintetis, bukan akurasi umum"),
    ("Midtrans sandbox", 4, 0, "1 Desember; Snap, pending, status, cancel")
], [2, .5, .5, 3.9])
p("Build produksi QA, TypeScript, ESLint file berubah dan git diff --check lulus 2 Desember. Total unit naik dari 758 ke 766 karena satu kasus auth server-owned dan tujuh kasus kalender. Tidak ada penghapusan/skip untuk menyembunyikan defect.")
p("Snapshot 24 November: unit 755/758, DB 5/7, browser 27/30. Retest 1 Desember: unit 754/758 karena fixture UI awal bulan ikut gagal. Setelah fix: 766/766, 7/7 dan 30/30. Denominator antar lapisan tidak dicampur.")
h("2 Defect dan Hasil Perbaikan")
table(["Kode", "Akar masalah", "Perbaikan dan hasil", "Status"], [
    ("QA-DEF-001", "Client mengirim privilege", "input false untuk role, premium, status dan streak; user tetap 403; profil biasa/admin tetap berjalan", "FIXED PASS"),
    ("QA-DEF-002", "Read mood sebelum transaksi", "Lock per user; 8 submit menjadi 1 log, 7 business rejection", "FIXED PASS"),
    ("QA-DEF-003", "Count terpisah dari insert", "Kuota dan insert dalam transaksi terkunci; total 5 dari 4 awal + 8 concurrent", "FIXED PASS"),
    ("QA-DEF-004", "Regex bukan kalender", "Parse/round trip tanggal UTC; overflow dan kabisat lulus", "FIXED PASS"),
    ("QA-TEST-001", "Fixture memakai tanggal aktual", "Bekukan Date di tengah bulan; mock menjalankan callback; FE tidak diubah", "FIXED PASS"),
    ("QA-ENV-001", "Model lama ditolak provider", "Model baru openai/gpt-5.4-mini; 5/5 lulus 1 Desember", "PULIH")
], [.85, 1.4, 3.8, .85])
h("3 Lingkungan dan Batas Verifikasi")
p("PostgreSQL 18 disposable localhost 55439; aplikasi QA 3100, SMTP penampung 2526 dan model fixture 3181. Tidak memakai data produksi. Lock berlingkup per user, bukan global, dan transaksi tidak memuat panggilan provider. Layanan sementara dihentikan setelah pengujian.")
p("Perubahan produk terbatas pada src/lib/auth.ts, mood/service.ts, diary/brave-choice-service.ts dan insight/service.ts. Schema, migration, dependency, .env dan UI produk tidak diubah. Mock API menjalankan callback; fixture increment streak mempunyai log kemarin. Barrier race tidak ditempatkan di dalam critical section agar tidak deadlock.")
p("Bukti terbaru: docs/qa-retests/2026-12-02/README.md dan JSON per-case. Provider live mengacu 1 Desember. Migration fresh 15 langkah dan schema diff lulus 24 November; tidak diulang setelah fix. Coverage historis: statements 93,85%; branches 85,11%; functions 98,15%; lines 93,98% pada include terpilih, bukan seluruh source. Coverage/load tidak diukur ulang setelah fix.")
h("4 Cara Menjalankan")
table(["Tujuan", "Command atau referensi"], [
    ("Regresi", "vitest run --maxWorkers=2"),
    ("DB QA", "QA_DATABASE_URL + QA_ALLOW_DB_WRITES=YES; vitest run --config tests/qa/integration.config.mts"),
    ("Browser QA", "QA_BASE_URL + akun dummy; playwright test --config tests/qa/playwright.config.ts"),
    ("Build types lint", "start-app.ps1 -Build; tsc --noEmit; ESLint scoped"),
    ("Provider", "node tests/qa/runtime/live-providers.cjs ai atau payment"),
    ("Setup dan bukti", "tests/qa/README.md; docs/qa-retests/2026-12-02/")
], [1.2, 5.7])
for number, category in [(5, "Black Box"), (6, "White Box")]:
    h(f"{number} Tabel Ringkasan {category}")
    rows = [c for c in catalog["cases"] if c["category"] == category]
    p("Status kelompok: " + "; ".join(f"{key} {value}" for key, value in Counter(c["status"] for c in rows).items()) + ". PASS hanya untuk scope bukti; PARTIAL masih memiliki variasi terbuka.")
    table(["Kode", "Apa yang diuji", "Apa yang dilakukan", "Status", "Dokumentasi"], [(c["id"], c["name"], c["actions"], c["status"], c["evidence"]) for c in rows], [.75, 1.15, 2, .65, 2.35])
h("7 Desain Kasus dan Variasi Rinci")
for c in catalog["cases"]:
    h(c["id"] + " " + c["name"], 2)
    p("Kategori: " + c["category"] + "; prioritas: " + c["priority"] + "; status: " + c["status"])
    p("Prasyarat data: " + c.get("data", c.get("target", "QA fixtures")))
    p("Langkah dan cabang: " + c["actions"])
    p("Oracle: " + c["expected"])
    p("Bukti dan batas: " + c["evidence"])
h("8 Planning Testing Eksternal")
p("Planning tersedia; hasil sesi, skor SUS dan feedback stakeholder belum tersedia. Parent email/consent/report dihapus dari scope. Baseline opsional, bukan prasyarat masuk home.")
table(["Tahap", "Aktivitas", "Output"], [
    ("Persiapan", "Build stabil, link, akun/data dummy, sandbox, persetujuan sesi, form dan kontak tim", "Checklist kesiapan"),
    ("User", "Landing, register/verifikasi/login, profil, baseline opsional, mood, dashboard, TemanCerita, Brave Choice, password, paket/payment sandbox, premium dan Insight", "Keberhasilan tugas dan kendala"),
    ("Admin", "Login, overview, navigasi, search/detail/status/premium user dummy, CRUD Brave Choice, safety review dan logout", "Keberhasilan dan aksi berisiko"),
    ("Retrospektif", "Setelah mencoba, responden menjelaskan ulang alasan tindakan dan bagian membingungkan", "Retrospective think aloud"),
    ("SUS", "10 item standar skala 1-5 sesudah sesi, urutan dan polaritas tetap", "Skor per responden dan role"),
    ("Tindak lanjut", "Kelompokkan bug, prioritas perbaikan, retest dan feedback stakeholder ketika diterima", "Rekomendasi dan laporan")
], [.9, 4, 2])
p("SUS: kontribusi ganjil = jawaban - 1; genap = 5 - jawaban. Jumlah dikali 2,5 menjadi skor 0-100, bukan persentase. Hitung per responden dengan 10 jawaban lengkap lalu ringkas terpisah User/Admin. Komentar, bug dan think aloud dianalisis terpisah dari skor. Jangan memakai uang asli, data diary sensitif atau mengubah user asli.")
p("PARTIAL tetap terbuka: positive Google OAuth, settlement provider nyata, human review/dataset AI lebih luas, variasi recovery/expiry dan audit aksesibilitas menyeluruh. Lulus regresi lokal tidak menyelesaikan semua variasi/SLA produksi. Tim melanjutkan evaluasi eksternal; keputusan produksi dan penerimaan stakeholder tetap terpisah.")
h("9 Bukti Per Kasus")
for title, report in [("Unit service API component", unit), ("Integrasi PostgreSQL", db)]:
    h(title, 2)
    for c in report["cases"]: p(f'[{c["status"]}] {c["file"]} | {c["name"]}')
h("Browser tiga project", 2)
for c in browser["cases"]: p(f'[{c["results"][-1]["status"]}] {c["project"]} | {c["name"]}')
h("Kesimpulan")
p("Empat defect produk dan satu fixture selesai diperbaiki; seluruh suite regresi yang dijalankan lulus. Berikutnya evaluasi eksternal, analisis SUS/temuan kualitatif, feedback stakeholder dan finalisasi. Implementasi fitur lengkap bukan berarti semua variasi QA atau persetujuan produksi selesai.")
footer = s.footer.paragraphs[0]; footer.text = "TemanTumbuh QA | 2 Desember 2026 | "
field = OxmlElement("w:fldSimple"); field.set(qn("w:instr"), "PAGE"); footer._p.append(field)
output = ROOT / "test-results/qa/testing_planning.docx"
output.parent.mkdir(parents=True, exist_ok=True); d.save(output)
print(output)
print(Counter(c["status"] for c in catalog["cases"]))
