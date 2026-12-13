# Dokumentasi Project

Folder ini hanya menyimpan dokumentasi yang dipakai untuk Doktek, testing, dan traceability project TemanTumbuh.

## Dokumen Utama

| File | Kegunaan |
|---|---|
| `API_docs.md` | Referensi endpoint API resmi aplikasi. |
| `functional-testing.csv` | Daftar skenario pengujian fungsional untuk fitur MVP dan Non-MVP. |
| `unit-testing.csv` | Daftar skenario unit/service/API test yang berasal dari automated Vitest suite. |
| `non-functional-testing.md` | Ringkasan pengujian non-functional requirement dan bukti automated test. |
| `external-retrospective-think-aloud.md` | Template evaluasi eksternal Retrospective Think Aloud dengan Bug Report Section. |
| `requirement-traceability-matrix.md` | Matriks keterlacakan requirement ke endpoint/flow dan file test. |
| `testing_planning.doc` | Planning QA terbaru, tabel seluruh kode QA-BB/QA-WB, bukti eksekusi dan gate eksternal. |
| `qa-findings.md` | Temuan produk yang direproduksi oleh QA, dampak, reproduksi dan rencana retest. |
| `qa-current-test-result.json` | Snapshot runner unit sebelum fix; hasil terbaru di `qa-retests/2026-12-02/unit-result.json`. |
| `qa-postgres-result.json` | Snapshot integrasi sebelum fix; hasil terbaru di `qa-retests/2026-12-02/postgres-result.json`. |
| `qa-browser-result.json` | Snapshot browser sebelum fix; hasil terbaru di `qa-retests/2026-12-02/browser-result.json`. |
| `qa-case-catalog.json` dan `qa-execution-summary.json` | Katalog/status agregat terbaru: 34 PASS dan 17 PARTIAL; tidak ada kelompok FAIL/BLOCKED, bukan semua variasi QA selesai. |

## Catatan

- Perbaikan BE dan regresi 2 Desember 2026 dicatat di `qa-retests/2026-12-02/README.md`. `testing_planning.doc`, katalog dan execution summary diselaraskan dengan 766/766 unit, 7/7 DB dan 30/30 browser. Coverage tetap snapshot historis; PARTIAL katalog bukan test runner yang gagal.

- Retest `.env` pada 1 Desember dicatat di `qa-retests/2026-12-01/`; gunakan untuk bukti AI/payment provider. Snapshot runner lama dipertahankan, sedangkan planning dan execution summary diperbarui setelah fix 2 Desember.

- Dokumen hasil ekstraksi/antara yang duplikatif tidak disimpan di folder ini.
- Hasil lokal seperti coverage report, Playwright report, dan test results tidak masuk repository.
- JSON ringkasan QA di `docs` menjadi bukti audit; trace, screenshot dan laporan HTML besar tetap di `test-results`/`coverage` yang diabaikan Git.
- CSV lama dan `QA_Internal_Audit_dan_Rencana_Testing.doc` adalah snapshot historis. Klaim `304 passed` atau `687 passed` di snapshot bukan hasil gate terbaru; gunakan planning dan JSON terkini.
