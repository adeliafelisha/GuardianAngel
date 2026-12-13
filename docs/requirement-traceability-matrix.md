# Requirement Traceability Matrix

Dokumen ini memisahkan test yang wajib karena kebutuhan Doktek dari test pendukung implementasi. Endpoint mengikuti backend route aktual yang dipakai aplikasi.

Pembaruan 2 Desember 2026: regresi unit/API/component 766/766, PostgreSQL 7/7 dan browser 30/30 lulus. Defect role, mood, kuota dan kalender telah diperbaiki. Bukti terbaru ada di `qa-retests/2026-12-02/`; Covered berarti cakupan yang diuji, bukan semua variasi atau sign-off produksi.

| Requirement | Endpoint / Flow Resmi | Test Utama | Status |
| --- | --- | --- | --- |
| Auth helper email | `POST /api/auth/check-email` | `tests/api/auth.test.ts` | Covered |
| Post-login redirect | `GET /api/auth/post-login-status` | `tests/api/auth.test.ts`, `tests/e2e/auth-and-guards.spec.ts` | Covered |
| Auth manual/social/password | `/api/auth/*` via Better Auth | `tests/qa/auth-hooks.test.ts`, `tests/qa/browser/product-flow.spec.ts`, `tests/qa/browser/authenticated.spec.ts` | Privilege server-owned dan regresi akses lulus; profil biasa/admin tetap berjalan. Email/session/reset lulus; positive Google masih terpisah. |
| Baseline assessment | `GET/POST/PATCH /api/baseline` | `tests/api/baseline.test.ts`, `tests/lib/baseline.service.test.ts` | Covered, termasuk aturan 8 jawaban |
| Mood check-in | `GET/POST /api/mood`, `PATCH /api/mood/streak` | `tests/api/mood/route.test.ts`, `tests/api/mood/streak/route.test.ts`, `tests/lib/mood/service.test.ts` | Covered, termasuk note maksimal 100 kata |
| TemanCerita diary | `GET /api/diary`, `GET /api/diary/count`, `GET /api/diary/:entryId/messages`, `POST /api/diary/chat/stream` | `tests/api/diary.test.ts`, `tests/api/diary-chat-stream.test.ts`, `tests/lib/diary/*` | Covered |
| BraveChoice | `GET/POST /api/diary/brave-choice`, status, stats, reset | `tests/api/brave-choice.test.ts`, `tests/qa/brave-choice-service.test.ts`, `tests/qa/brave-choice-hook.test.tsx`, `tests/qa/integration/races.integration.ts` | Kuota memakai transaksi dan lock per user; race lulus dengan total 5, tujuh penolakan kuota dari delapan request ketika sudah ada empat log. |
| Parent consent/report/cron | Dihapus pada scope checkout terbaru | Tidak ada route/test aktual untuk fitur historis ini | Di luar scope produk terbaru; referensi Covered sebelumnya sudah tidak berlaku. |
| Payment create/cancel/webhook | `POST /api/payment/create`, `POST /api/payment/cancel`, `POST /api/payment/notification` | `tests/api/payment.test.ts`, `tests/api/payment-cancel-notification.test.ts` | Covered; Doktek harus memakai `/api/payment/notification`, bukan `/api/api/payment/webhook` |
| Subscription status | `GET /api/subscription/status` | `tests/api/subscription.test.ts`, `tests/lib/subscription/service.test.ts` | Covered |
| Insight Dashboard | `GET /api/insight`, `POST /api/insight/generate` | `tests/api/insight.test.ts`, `tests/lib/insight/service.test.ts` | Covered untuk API, premium gating, dan privacy guard output |
| Admin Overview/Users/Quiz | `GET /api/admin/overview`, `GET /api/admin/users`, `GET /api/admin/quiz` | `tests/api/admin.test.ts`, `tests/e2e/auth-and-guards.spec.ts` | Covered untuk 401/403/200 API dan unauth route guard |
| Admin mutasi User dan CMS | Server action pada `src/lib/admin/action.ts` dan `quiz-action.ts` | `tests/qa/admin-actions.test.ts`, `tests/qa/quiz-actions.test.ts`, `tests/qa/browser/admin-mutations.spec.ts` | Unit dan browser/persistence tersedia; hasil aktual pada JSON QA terbaru. |
| Safety alert review | `/api/admin/safety-alerts` dan detail | `tests/api/admin.test.ts`, `tests/features/admin-safety.test.tsx`, `tests/qa/integration/persistence.integration.ts` | Review, encryption, privacy projection dan CAS database diuji. |
| Non-functional | Security headers, email verification, trusted Google linking, privacy guard, performance budget lokal, browser compatibility | `tests/nfr/non-functional-requirements.test.ts`, `tests/e2e/nfr-smoke.spec.ts`, privacy/encryption unit tests | Covered untuk automated local NFR; load test produksi, uptime monitoring, dan pentest tetap perlu workflow terpisah |

Catatan koreksi Doktek:
- Payment webhook resmi aplikasi adalah `POST /api/payment/notification`.
- TemanCerita menggunakan tabel `diary` dan `diary_message`, bukan `stories`.
- Endpoint support yang dipakai aplikasi seperti `/api/diary/count`, `/api/diary/chat/stream`, `/api/insight/*`, dan `/api/payment/cancel` perlu tercatat jika dianggap API resmi.

## Bukti QA Terbaru

Rujuk `testing_planning.doc`, `qa-case-catalog.json` dan `qa-retests/2026-12-02/` untuk status terbaru. Empat modul BE diperbaiki tanpa mengubah schema, migration atau UI; test tidak di-skip. JSON root hasil runner lama merupakan snapshot historis. Coverage 24 November tidak dihitung ulang setelah fix. Mood concurrent kini menghasilkan satu log; kalender Insight menolak tanggal overflow dan mempertahankan tanggal kabisat valid.
