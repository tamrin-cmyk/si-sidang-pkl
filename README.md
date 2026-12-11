# SI-SIDANG PKL — Sistem Penilaian Sidang Laporan PKL
**SMK Negeri 6 Tebo • Tahun Pelajaran 2026/2027**

Aplikasi web berbasis HTML5, CSS3, Vanilla JavaScript (ES Modules), dan Firebase (Authentication + Cloud Firestore) tanpa memerlukan proses build atau instalasi Node.js.

## Fitur Utama
1. **Autentikasi Penguji & Panitia:** Login, pendaftaran akun penguji/admin, dan reset password.
2. **Data 12 Peserta Awal Siap Pakai:** Tombol *Muat 12 Peserta Awal* otomatis mengisi ke-12 peserta sidang kelas XII DKV beserta NISN.
3. **Kalkulasi Bobot Otomatis:**
   - Sistematika & Tata Tulis Laporan (20%)
   - Isi & Kesesuaian Kompetensi Keahlian (25%)
   - Teknik Presentasi & Media Tayang (20%)
   - Penguasaan Materi & Tanya Jawab (25%)
   - Sikap, Etika & Penampilan (10%)
4. **Cetak Lembar Penilaian Resmi Berkop Sekolah:** Siap cetak ukuran A4 lengkap dengan rubrik, panduan konversi predikat (A/B/C/D), catatan revisi, dan pengesahan penguji.
5. **Ekspor Rekap Excel (.CSV):** Unduh seluruh leger nilai peserta dalam satu klik.

## Panduan Konfigurasi Firebase
1. Buka [Firebase Console](https://console.firebase.google.com/) dan buat proyek baru (`Add Project`).
2. Pada menu **Authentication -> Sign-in method**, aktifkan provider **Email/Password**.
3. Pada menu **Firestore Database**, klik **Create Database** (pilih lokasi `asia-southeast2` Jakarta), lalu salin isi file `firestore.rules` ke tab **Rules** dan klik **Publish**.
4. Masuk ke **Project Settings -> General -> Your Apps -> Web (`</>`)**, daftarkan aplikasi web, lalu salin objek `firebaseConfig` ke dalam file `js/firebase-config.js`.

## Panduan Upload ke GitHub & Deploy ke Vercel
1. Buat repository baru di [GitHub](https://github.com/new), lalu unggah seluruh isi folder proyek ini (`index.html`, `css/`, `js/`, `firestore.rules`, `vercel.json`, `README.md`).
2. Login ke [Vercel](https://vercel.com/) menggunakan akun GitHub, pilih **Add New Project -> Import** repository tersebut, biarkan **Framework Preset: Other** dan **Build Command** kosong, lalu klik **Deploy**.
