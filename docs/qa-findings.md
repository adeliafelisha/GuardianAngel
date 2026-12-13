# Temuan QA Produk TemanTumbuh

## Perbaikan 2 Desember 2026

Empat defect produk dan fixture UI Insight telah diperbaiki. Rincian perubahan dan hasil regresi setelah perbaikan dicatat di [laporan 2 Desember](qa-retests/2026-12-02/README.md). Bagian berikut adalah riwayat reproduksi sebelum perbaikan, termasuk pernyataan tidak ada perubahan core pada tahap audit/retest awal; bukan status source setelah perbaikan.

| Area terbaru | Status |
|---|---|
| QA-DEF-001 sampai QA-DEF-004 | FIXED dan retest PASS |
| QA-TEST-001 | Fixture diperbaiki; PASS |
| Unit / DB / browser | 766/766; 7/7; 30/30 PASS, 0 FAIL |
| Katalog black/white box | 34 PASS, 17 PARTIAL; variasi tersisa tetap terbuka |
| Provider live 1 Desember | AI 5/5; Midtrans sandbox 4/4 PASS |
| Testing eksternal | Planning tersedia; hasil dan feedback stakeholder belum tersedia |

## Retest Environment 1 Desember 2026

Dengan `.env` terbaru (`LLM_MODEL=openai/gpt-5.4-mini`), lima skenario sintetis AI live lulus dan empat pemeriksaan Midtrans sandbox lulus. Kendala konfigurasi `QA-ENV-001` sebelumnya sudah tidak muncul pada scope ini; hasil lima skenario bukan klaim akurasi model secara umum atau pengganti human review.

Retest PostgreSQL tetap mereproduksi duplikasi mood (8 log, expected 1) dan kuota Brave Choice terlewati (12, batas 5). Retest role di aplikasi QA juga tetap menghasilkan akses admin 200 untuk User, expected 403. Tidak ada kode produk diperbaiki pada tahap retest ini. Ringkasan dan laporan per-case disimpan di `docs/qa-retests/2026-12-01/`; tabel di bawah mempertahankan temuan baseline historis beserta penyebabnya.

Regresi terbaru: 754/758 lulus. Tiga kegagalan adalah kontrak tanggal Insight; satu lainnya adalah `QA-TEST-001` pada `tests/features/insight-page.test.tsx:154`. Fixture memakai hari ini dan dua hari sebelumnya, tetapi mengasumsikan semuanya berada pada bulan yang sama. Pada 1 Desember, data sebelumnya masuk November dan pencarian `getByText("5/5")` menemukan beberapa elemen. Ini masalah kestabilan fixture/assertion yang perlu ditangani pada tahap perbaikan; belum menjadi bukti defect FE.

Baseline: branch `dev`, commit `0e74c165b0afca856bbf2ba5e2486c3ceee9920f`. Reproduksi memakai PostgreSQL disposable lokal, bukan data produksi. Produk belum layak memperoleh sign-off eksternal selama blocker terbuka. Test yang mengungkap defect tetap dipertahankan dan tidak di-skip.

| ID | Prioritas | Temuan | Bukti test | Owner dan retest |
|---|---|---|---|---|
| QA-DEF-001 | P0 | User dapat mengubah `role` melalui update profil lalu mendapat akses API admin | `tests/qa/browser/product-flow.spec.ts`: ordinary account cannot grant itself admin privileges | BE auth; larang client menulis field privilege, lalu pastikan User tetap mendapat 403 serta premium tidak dapat diberikan sendiri |
| QA-DEF-002 | P0 | Dua atau lebih request mood hari sama dapat membuat duplikasi | `tests/qa/integration/races.integration.ts`: delapan read overlap menghasilkan delapan log, expected satu | BE mood; atomic day invariant, rollback dan timezone boundary, ulangi race |
| QA-DEF-003 | P0 | Kuota Brave Choice basic dapat terlewati oleh request paralel | `tests/qa/integration/races.integration.ts`: 4 existing + 8 concurrent menghasilkan 12 jawaban, batas 5 | BE kuis; atomic quota check/write; ulangi basic/premium/reset boundary |
| QA-DEF-004 | P1 | Validasi tanggal Insight menerima tanggal yang tidak ada secara kalender | `tests/qa/insight-calendar-contract.test.ts`: 2026-02-30, bulan 00 dan 13 harus ditolak | BE Insight; calendar validation dan API regression; jangan sekadar mengecek regex |
| QA-ENV-001 | Konfigurasi pulih pada 1 Desember | Kendala model lama tidak muncul lagi setelah `.env` memakai `openai/gpt-5.4-mini`; 5/5 skenario sintetis live lulus | `docs/qa-retests/2026-12-01/ai-result.json`; hasil sebelum pembaruan tetap diarsipkan | Human review dan perluasan dataset tetap diperlukan; empat defect kode di atas belum diperbaiki |

## Reproduksi

QA-DEF-001: buat akun dummy, verifikasi melalui SMTP QA, login, kirim `POST /api/auth/update-user` dengan body `{ "role": "admin", "isPremium": true }`. `GET /api/admin/overview` harus 403; aktual 200. Semua langkah hanya dilakukan pada akun QA lokal. Tidak ada akun deployment nyata yang dinaikkan rolenya.

QA-DEF-002: gunakan user QA tanpa log hari ini; jalankan delapan `createMoodLog` bersamaan dengan hasil pembacaan log sebelumnya disinkronkan. Query dan transaksi tetap menggunakan PostgreSQL asli; barrier test hanya mengendalikan urutan waktu agar overlap dapat direproduksi. Expected satu record, aktual delapan.

QA-DEF-003: user basic sudah memakai empat dari lima soal; kirim delapan jawaban bersamaan. Expected total tidak melebihi lima, aktual dua belas. Reset tidak dipakai untuk mengakali hasil.

QA-DEF-004: `assertDateKey` saat ini hanya memeriksa pola teks. Test menuntut penolakan tanggal kalender tidak valid; hasil terbaru dicatat pada per-case runner JSON.

## Batas Perubahan dan Bukti

Core `src/**` dan schema/migration tidak diubah. Client Prisma serta Next types hanya diregenerasi agar cocok dengan source terbaru. Satu fixture existing auth test diperbarui karena baseline sudah opsional. Jangan mengubah expectation defect menjadi sukses untuk menghilangkan hasil merah.

Lima integrasi awal berhasil: rollback, idempotent premium activation, CAS review, persistence kuis, serta unique email. Uji payment provider memakai Midtrans sandbox (create Snap, pending, status, cancel), tanpa uang asli. Signed settlement webhook pada aplikasi QA diuji terpisah dengan key fixture, bukan dianggap bukti simulator settlement provider.

Laporan Playwright menyimpan artifact lokal di `test-results/qa`; jangan mempublikasikan trace mentah karena dapat memuat session fixture. JSON ringkasan di `docs` harus disanitasi dari cookie/token sebelum dibagikan.
