# Perbaikan Defect dan Regresi QA

Tanggal: 2 Desember 2026 (Asia/Jakarta).

## Akar Masalah dan Perbaikan

| ID | Akar masalah | Perbaikan | Bukti regresi |
|---|---|---|---|
| QA-DEF-001 | Better Auth additionalFields menerima input role dan entitlement dari client. | `src/lib/auth.ts`: `input: false` untuk role, isPremium, status, currentStreak. Perubahan oleh service/admin tetap melalui backend. | Test konfigurasi auth; browser memastikan akses admin tetap 403, field database tidak berubah, tetapi nama/tahun lahir/gender masih dapat diedit. |
| QA-DEF-002 | Mood membaca log/streak sebelum transaksi, sehingga request paralel sama-sama menganggap belum ada log. | `src/lib/mood/service.ts`: kunci baris user dengan SELECT FOR UPDATE dalam interactive transaction, lalu baca, validasi dan simpan memakai transaction client yang sama. | Delapan submit paralel: tepat satu berhasil, tujuh ditolak dengan pesan sudah check-in, satu log tersimpan. |
| QA-DEF-003 | Hitung penggunaan dan insert kuis dilakukan terpisah. | `src/lib/diary/brave-choice-service.ts`: per-user row lock; baca entitlement, hitung kuota dan insert dalam transaksi yang sama. | Dengan empat log awal, delapan submit paralel menambah tepat satu log; sisanya QUIZ_QUOTA_EXCEEDED. |
| QA-DEF-004 | Regex hanya memeriksa bentuk YYYY-MM-DD. | `src/lib/insight/service.ts`: validasi parse dan round-trip tanggal UTC. Tanggal overflow ditolak dengan INVALID_DATE. | Tiga kontrak lama ditambah kasus tahun kabisat 2000/1900/2024/2026 dan akhir bulan. |
| QA-TEST-001 | Fixture UI memakai tanggal aktual; di awal bulan dua mood masuk bulan lalu, bertentangan dengan asumsi statistik test. | Bekukan Date pada 15 Juni; timer asynchronous tetap asli dan dipulihkan setelah suite. Tidak mengubah FE mengikuti asumsi test. | Suite UI Insight dan regresi lengkap. |

Mock unit/API mood dan Brave Choice disesuaikan agar menjalankan callback transaksi, bukan mengembalikan hasil transaksi palsu yang melewati logika service. Fixture API untuk increment streak kini mempunyai log hari sebelumnya. Barrier lama di dalam pembacaan mood diganti concurrent calls di luar lock, karena menunggu semua request di dalam critical section akan deadlock. Assertion tidak dilonggarkan: kedua race harus menghasilkan tepat satu sukses, dan penolakan harus berupa business error yang benar.

## Hasil Verifikasi

| Pemeriksaan | Hasil |
|---|---|
| Unit/service/API/component lengkap | 766/766 PASS; 0 FAIL |
| PostgreSQL disposable nyata | 7/7 PASS; 0 FAIL |
| Browser/API terautentikasi | 30/30 PASS; Chromium, WebKit, mobile Chrome; 0 skipped/flaky |
| TypeScript `tsc --noEmit` | PASS |
| ESLint file produk/test yang diubah | PASS |
| `git diff --check` | PASS |
| Build produksi dengan environment QA | PASS; kompilasi, TypeScript dan 48 halaman berhasil |

Jumlah unit sebelumnya 758; satu tes konfigurasi field server-owned dan tujuh kasus kalender ditambahkan sehingga menjadi 766. Tiga kegagalan tanggal lama, satu fixture UI lama, dua race database dan satu skenario role yang sebelumnya gagal kini lulus. Browser mengeksekusi skenario role di ketiga project.

Bukti per-case tersanitasi: `unit-result.json`, `postgres-result.json`, `browser-result.json` dan `summary.json` di folder ini. Sumber runner mentah ada pada `test-results/qa/fix-*.json`, tidak untuk dibagikan karena artifact mentah bisa mengandung data sesi. Jalankan `node tests/qa/runtime/collect-fix-retest.mjs` untuk membentuk ulang ringkasan dari hasil runner tersebut.

Perintah regresi: `vitest run --maxWorkers=2`; `vitest run --config tests/qa/integration.config.mts`; `playwright test --config tests/qa/playwright.config.ts`; `tsc --noEmit`; ESLint scoped; `powershell -NoProfile -File tests/qa/runtime/start-app.ps1 -Build`. Environment integration/browser dibatasi ke localhost QA sesuai guard konfigurasi.

## Batas Verifikasi

- Integrasi dan browser menggunakan PostgreSQL disposable lokal serta SMTP/AI fixture. Tidak menyentuh database produksi atau credential pengguna asli.
- Tidak ada perubahan schema, migration, dependency, `.env`, atau UI produk. Perubahan produk terbatas pada empat modul BE di atas.
- Row lock berlingkup per pengguna; request pengguna yang sama diserialisasi sampai commit/rollback, bukan dikunci secara global. Transaksi tidak memuat panggilan provider eksternal.
- AI live 5/5 dan payment sandbox 4/4 adalah bukti retest 1 Desember, bukan dijalankan ulang pada tahap perbaikan ini.
- Positive Google OAuth interaktif, settlement provider nyata dan human review AI tetap gate terpisah. Hasil lokal tidak membuktikan SLA, kapasitas produksi, atau seluruh kemungkinan bebas bug.
- Snapshot 24 November dan 1 Desember dipertahankan sebagai riwayat. Laporan ini menjadi status perbaikan terbaru; `docs/testing_planning.doc`, katalog dan execution summary diperbarui pada tahap sinkronisasi dokumentasi setelah fix.
