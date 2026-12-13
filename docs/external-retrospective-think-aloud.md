# Evaluasi Eksternal - Retrospective Think Aloud

Dokumen ini menempatkan hasil Retrospective Think Aloud sebagai evaluasi eksternal. Bug report section sengaja diletakkan sebelum analisis akhir agar temuan aplikasi terlihat dulu dan bisa langsung diturunkan menjadi upaya perbaikan.

## Status dan Scope Terbaru

Pembaruan 2 Desember 2026: planning tersedia; belum ada hasil eksternal, skor SUS atau feedback stakeholder yang dilaporkan. Regresi lokal sesudah fix lulus 766/766 unit/API/component, 7/7 PostgreSQL dan 30/30 browser. Tim melanjutkan persiapan/pelaksanaan evaluasi eksternal; hasil ini bukan penerimaan akhir stakeholder.

Siapkan link/build stabil, akun admin, user/konten dummy, instruksi payment sandbox, form evaluasi, persetujuan sesi dan kontak tim. Jangan melakukan pembayaran uang asli atau memakai diary sensitif. Parent email/consent/report dihapus dari scope terbaru, dan baseline bersifat opsional.

## Tujuan

Evaluasi dilakukan untuk mengetahui apakah pengguna dapat menyelesaikan alur MVP TemanTumbuh dengan jelas, aman, dan minim kebingungan. Fokus evaluasi adalah hambatan nyata yang muncul saat pengguna mencoba fitur, bukan hanya penilaian kepuasan di akhir.

## Metode

Metode yang digunakan adalah Retrospective Think Aloud. Responden menjalankan skenario penggunaan terlebih dahulu, lalu setelah sesi selesai responden diminta menceritakan ulang apa yang dipikirkan, bagian yang membingungkan, dan alasan tindakan yang dilakukan. Catatan evaluator digunakan untuk mengubah temuan menjadi bug report.

Sesudah mencoba aplikasi, responden juga mengisi 10 item SUS standar skala 1-5. Pertahankan urutan dan polaritas instrumen; pertanyaan komentar/bug bukan item tambahan SUS. Kontribusi ganjil = jawaban - 1; genap = 5 - jawaban; jumlah kontribusi dikali 2,5 menghasilkan skor 0-100, bukan persentase. Hitung per responden dengan 10 jawaban lengkap, kemudian ringkas per role User/Admin. Think aloud dan bug report dianalisis terpisah.

## Cakupan Skenario MVP

| Kode | Fungsi MVP | Skenario Evaluasi |
|---|---|---|
| F001 | Social Auth | Responden menemukan opsi masuk/daftar dengan Google. |
| F002 | Registrasi User | Responden mencoba membuat akun manual dan memahami validasi form. |
| F003 | Login User | Responden mencoba login manual dan memahami pesan error. |
| F004 | Kelola Profil | Responden menemukan halaman profil dan memahami aksi edit profil. |
| F005 | Update Security | Responden menemukan alur lupa password/ganti password. |
| F006 | Baseline Questions | Responden memahami pertanyaan awal dan tombol lanjut/simpan. |
| F007 | Mood Check-In | Responden memilih mood dan mengisi catatan maksimal 100 kata. |
| F008 | Parent Email historis | Dikeluarkan dari sesi: fitur parent telah dihapus dari scope. |
| F009 | User Dashboard | Responden membaca statistik, streak, dan navigasi utama. |
| F010 | Safe Diary | Responden membuka ruang diary dan mencoba mengirim pesan. |
| F011 | Brave Choice | Responden menemukan kuis Brave Choice dari area Safe Diary. |

## Cakupan Premium dan Admin

| Area | Skenario |
|---|---|
| Subscription dan payment | Membandingkan paket, mencoba pembayaran sandbox, memahami pending/berhasil/gagal dan memeriksa status premium. |
| Insight | Mengakses Insight premium, membaca grafik/ringkasan/rekomendasi dan mencoba generate jika data memungkinkan. |
| Admin akses dan overview | Login, membaca dashboard, berpindah menu dan logout; memastikan akses privat ditolak setelah logout. |
| Admin user | Search/detail/status/premium pada user dummy; tidak mengubah pengguna asli. |
| Admin Brave Choice | Tambah, edit, nonaktifkan/hapus konten dummy serta memeriksa konfirmasi dan persistence. |
| Admin safety | Membaca dan mencoba alur review alert dummy tanpa mengekspos data sensitif. |

Output sesi: keberhasilan tugas, kendala, bug dengan langkah reproduksi, skor SUS per role, prioritas perbaikan dan retest. Feedback stakeholder dari video dicatat saat diterima, tidak dianggap sudah ada.

## Bug Report Section

Gunakan tabel ini untuk memasukkan temuan dari sesi presentasi atau sesi responden. Kolom severity dapat menggunakan High, Medium, atau Low.

| ID Bug | Fungsi | Severity | Langkah Reproduksi | Hasil Aktual | Hasil yang Diharapkan | Upaya Perbaikan | Status |
|---|---|---|---|---|---|---|---|
| BUG-001 | Fxxx - Nama Fungsi | High/Medium/Low | 1. Buka ... 2. Klik ... | Jelaskan perilaku aplikasi yang terjadi. | Jelaskan perilaku yang seharusnya. | Jelaskan rencana/fix yang dilakukan. | Open/In Progress/Fixed |

## Catatan Retrospektif Responden

| Responden | Skenario | Kutipan/Parafrase Think Aloud | Interpretasi Evaluator |
|---|---|---|---|
| R1 | Fxxx | "..." | ... |

## Ringkasan Temuan

Ringkasan dibuat setelah bug report terisi. Kelompokkan temuan berdasarkan tema, misalnya validasi form, navigasi, keterbacaan, feedback setelah submit, dan pemahaman fitur premium/non-premium.

## Rekomendasi Perbaikan

Prioritaskan perbaikan yang menghambat penyelesaian alur MVP. Temuan high severity diperbaiki terlebih dahulu, disusul medium severity yang memengaruhi kejelasan dan kenyamanan pengguna.
