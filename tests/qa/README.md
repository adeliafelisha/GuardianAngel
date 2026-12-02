# QA Gap Suite

Suite menguji kode produk asli. Pada audit awal source tidak diubah; pada 2 Desember empat modul BE diperbaiki untuk privilege, mood/kuota concurrent dan kalender, lalu diretest. Schema dan UI produk tidak diubah. Test default mengisolasi database/provider dengan mock. Smoke ONNX memakai production inference dan model asli melalui child process, tanpa database/jaringan.

## Lokal tanpa layanan eksternal

```powershell
corepack pnpm exec vitest run tests/qa --maxWorkers=2
corepack pnpm test
corepack pnpm exec eslint tests/qa
```

`fixtures/baseline-runtime.cjs` hanya menetralkan marker `server-only` di child process Node. Algoritma inference dan file model tetap asli. Tidak ada mock hasil inference.

## Integrasi PostgreSQL

Siapkan PostgreSQL disposable lokal dengan database bernama `qa_temantumbuh` atau awalan `qa_` / `test_`. Suite tidak membuat database dan tidak otomatis menjalankan migration. Gunakan schema aplikasi yang sudah dimigrasikan di database QA; jangan arahkan migration ke database aktif.

```powershell
$env:QA_DATABASE_URL='postgresql://USER:PASSWORD@127.0.0.1:5432/qa_temantumbuh'
$env:QA_ALLOW_DB_WRITES='YES'
corepack pnpm exec vitest run --config tests/qa/integration.config.mts
```

Konfigurasi menolak host nonlokal, nama database tanpa awalan QA/test, dan kredensial yang belum diberikan. Tidak membaca `.env` aplikasi dan tidak fallback ke `DATABASE_URL`. Suite membuat ID unik per run dan menghapus hanya ID fixture tersebut. Kasus: rollback nyata, aktivasi subscription bersamaan/idempotensi, konflik review dua admin, persistence Brave Choice, serta unique email concurrent.

## Browser dengan autentikasi nyata

Jalankan aplikasi terpisah memakai database QA, seed akun User/Admin terverifikasi, profil lengkap dan mood hari ini agar alur menuju `/home` dapat diuji. Jangan gunakan akun asli. Konfigurasi tidak menjalankan server aplikasi otomatis dan tidak me-mock request.

```powershell
$env:QA_BASE_URL='http://127.0.0.1:3100'
$env:QA_ALLOW_DB_WRITES='YES'
$env:QA_USER_EMAIL='qa-user@example.invalid'
$env:QA_USER_PASSWORD='<password-fixture>'
$env:QA_ADMIN_EMAIL='qa-admin@example.invalid'
$env:QA_ADMIN_PASSWORD='<password-fixture>'
corepack pnpm exec playwright test --config tests/qa/playwright.config.ts
```

Browser suite memeriksa login/session, hak akses API, halaman admin atau dashboard user, overflow, logout dan guard sesudah logout di Chromium, WebKit dan mobile Chrome. Kredensial tidak ditulis ke source atau dokumen. Trace dapat berisi session/data fixture; jangan publikasikan mentah.

## Status Eksekusi Lanjutan

Pembaruan 24 November 2026: database disposable PostgreSQL 18 berhasil dijalankan di port 55439. Lima integrasi awal sudah dijalankan; dua invariant konkurensi tambahan mereproduksi defect mood dan Brave Choice. Assertion yang gagal sengaja dipertahankan, bukan di-skip atau diubah menjadi karakterisasi bug yang lulus.

Alur browser/API nyata kini mencakup email verification melalui SMTP penampung lokal, reset password/token reuse, profil, baseline ONNX, mood, diary stream dan ownership, signed webhook/entitlement/insight, OAuth entry/invalid state, CRUD admin/CMS, serta keyboard/overflow. Respons model di aplikasi QA memakai fixture lokal. Ini berbeda dari evaluasi model live yang mempunyai laporan terpisah.

Test provider opt-in memakai data sintetis saja:

```powershell
node tests/qa/runtime/live-providers.cjs ai
node tests/qa/runtime/live-providers.cjs payment
```

Script membaca credential dari `.env` ke memori tanpa mencetaknya; payment menolak mode produksi. Payment sandbox membuat transaksi dummy dan membatalkan bank-transfer pending. Positive Google OAuth memerlukan akun interaktif; klasifikasi AI aktual bergantung model yang tersedia pada provider. Hasilnya tidak diganti dengan fixture agar terlihat Pass.

## Menyiapkan Lingkungan Reproducible

```powershell
powershell -NoProfile -File tests/qa/runtime/start-postgres.ps1
$env:QA_DATABASE_URL='postgresql://qa@127.0.0.1:55439/qa_temantumbuh'
corepack pnpm exec prisma db push --config tests/qa/prisma.config.ts
corepack pnpm exec prisma generate --config tests/qa/prisma.config.ts
node tests/qa/runtime/local-services.cjs
# Terminal terpisah:
powershell -NoProfile -File tests/qa/runtime/start-app.ps1
# Setelah server siap, pada terminal lain:
corepack pnpm exec tsx tests/qa/runtime/seed.ts
```

Bootstrap PostgreSQL membuat cluster baru, bukan memakai service/database existing. Fixture SMTP di port 2526 dan inbox/LLM di 3181 hanya bind localhost. App QA di 3100 menimpa seluruh environment database, email, Google, payment dan AI dengan nilai QA. Jangan memakai akun seed ini pada deployment nyata. Hentikan server fixture dengan Ctrl+C dan cluster memakai `pg_ctl stop -D <dataDirectory-dari-runtime.json> -m fast` setelah pengujian.

## Sisa Gate dan Temuan Produk

Pembaruan 2 Desember: empat modul BE diperbaiki dan regresi lulus 766/766 unit, 7/7 DB, 30/30 browser. Schema dan UI tidak diubah; assertion defect tetap aktif. Lihat `docs/testing_planning.doc`, `docs/qa-case-catalog.json` dan `docs/qa-retests/2026-12-02/`. Positive Google OAuth, provider settlement dan human review AI tetap terpisah. PARTIAL katalog bukan kegagalan runner; load/coverage lama bukan pengukuran produksi baru.
