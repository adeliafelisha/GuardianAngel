# Retest Setelah Pembaruan Environment

Tanggal: 1 Desember 2026. Model: openai/gpt-5.4-mini. Kode produk tidak diubah.

| Scope | Hasil |
|---|---|
| AI live, lima pesan sintetis | 5/5 PASS |
| Midtrans sandbox | 4/4 PASS |
| Unit/service/component | 754/758 PASS; 4 FAIL |
| PostgreSQL QA nyata | 5/7 PASS; 2 FAIL |
| Targeted role regression | 0/1 PASS; 1 FAIL |

## Masalah yang Tetap Terbuka

| ID | Lokasi | Penyebab / hasil |
|---|---|---|
| QA-DEF-001 | src/lib/auth.ts:161 dan :171 | Field privilege masih dapat dikirim lewat update profil; User mengakses admin 200, expected 403. |
| QA-DEF-002 | src/lib/mood/service.ts:29 | Pemeriksaan hari dan penyimpanan belum atomik; 8 request membuat 8 log. |
| QA-DEF-003 | src/lib/diary/brave-choice-service.ts:192 | Count kuota dan create terpisah; total 12 melebihi batas 5. |
| QA-DEF-004 | src/lib/insight/service.ts:53 | Regex format belum memvalidasi tanggal kalender; lihat unit-result.json. |

QA-ENV-001 tidak muncul lagi pada model baru: kelima klasifikasi acuan cocok. Ini hanya smoke dataset kecil, bukan akurasi umum. Pengujian provider settlement simulator, positive Google OAuth dan human review tidak dicakup retest ini. Laporan planning 24 November adalah snapshot historis; gunakan hasil bertanggal ini untuk perubahan environment. Perbaikan produk belum dilakukan, sesuai permintaan retest dahulu.

## Temuan Tambahan pada Script Test

QA-TEST-001: tests/features/insight-page.test.tsx:154 memakai today, yesterday, dan today-2 untuk asumsi statistik bulan ini 5/2/3.3. Pada 1 Desember, dua catatan fixture masuk November; UI menampilkan beberapa nilai 5/5 dan getByText("5/5") menjadi ambigu. Perlu verifikasi/fiksasi clock fixture atau expectation yang mengikuti filter bulan, bukan mengubah FE untuk mengikuti asumsi test. Belum diperbaiki pada tahap retest.
