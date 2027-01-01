# Panduan Deploy SIM-CKG Puskesmas Kebonagung dengan Convex

Repositori ini mendukung **Convex** sebagai pengganti Cloudflare Worker dan D1 (database cloud + backend API dalam satu layanan). Selama `VITE_CONVEX_URL` belum diisi, aplikasi tetap berjalan otomatis menggunakan server Express lokal untuk kebutuhan pratinjau.

## Prasyarat
- Repositori sudah didorong ke GitHub
- Akun **Convex** (https://convex.dev)
- Akun **Vercel** atau **Netlify** (untuk menayangkan tampilan web)
- Node.js 18+

## 1. Hubungkan Proyek ke Convex
Clone repositori Anda lalu jalankan:

```bash
npm install
npx convex dev
```

Ikuti petunjuk di browser untuk login dan membuat proyek Convex baru. Convex akan otomatis membuat skema & index berdasarkan `convex/schema.ts`:
- `users` (index: `by_userId`)
- `sessions` (index: `by_tokenHash`, `by_userId`, `by_expiresAt`)
- `activities` (index: `by_tanggal`, `by_desa`, `by_kategori`)
- `agendas` (index: `by_tanggal`, `by_desa`)
- `villageTargets` (index: `by_desa`)

## 2. Atur Environment Variables untuk Akun Awal
Password akun awal **tidak ditulis di source code**. Simpan di Convex Dashboard (**Settings → Environment Variables**) atau lewat CLI:

```bash
npx convex env set SEED_ADMIN_USER kebonagung.tu@gmail.com
npx convex env set SEED_ADMIN_PASSWORD "<password_admin>"

npx convex env set SEED_PJ_USER pjckg
npx convex env set SEED_PJ_PASSWORD "<password_pj>"

npx convex env set SEED_STAFF_USER ckgpkm
npx convex env set SEED_STAFF_PASSWORD "<password_karyawan>"
```

## 3. Jalankan Seed Awal (12 Desa & 3 Peran)
```bash
npx convex run seed:bootstrap
```

Perintah ini aman dijalankan ulang karena tidak menimpa data target atau akun yang sudah ada.

## 4. Deploy Backend Convex ke Produksi
```bash
npx convex deploy
```

Salin URL produksi Convex yang tampil (contoh: `https://nama-project.convex.cloud`).

> Ulangi langkah **Environment Variables** dan **`npx convex run seed:bootstrap --prod`** pada deployment produksi bila belum diisi di tab Production di Convex Dashboard.

## 5. Deploy Frontend ke Vercel / Netlify
1. Hubungkan repositori GitHub Anda ke **Vercel** atau **Netlify**.
2. Gunakan pengaturan build:
   - **Build command**: `npm run build`
   - **Output directory**: `dist`
3. Tambahkan Environment Variable:
   - `VITE_CONVEX_URL` = URL produksi Convex Anda (contoh: `https://nama-project.convex.cloud`)
4. Jalankan deploy. Frontend akan otomatis terhubung ke Convex.

## Ringkasan Hak Akses (3 Peran)
- **Admin** (`admin`): Akses penuh — data karyawan, target 12 desa, agenda, kegiatan, laporan, dan panduan deploy.
- **PJ CKG** (`pj_ckg`): Kelola jadwal/agenda (tambah, ubah, hapus, upload/download), entri/ubah/hapus kegiatan, lihat semua hasil, dan unduh/cetak laporan.
- **Karyawan** (`karyawan`): Entri data kegiatan CKG, melihat jadwal (hanya baca), dan melihat hasil capaian CKG (tanpa tombol ubah/hapus/kelola karyawan).

## Catatan Keamanan
- Password di-hash dengan **PBKDF2-SHA256** (100.000 iterasi) menggunakan salt acak per pengguna.
- Token sesi berupa nilai acak 256-bit yang hanya disimpan di memori browser dan disimpan sebagai hash **SHA-256** di tabel `sessions`.
- Query `publicSummary:get` hanya mengembalikan angka agregat capaian (tanpa nama petugas, password, atau data pribadi).
- Semua mutasi sensitif memvalidasi sesi aktif dan peran pengguna di sisi server Convex.
