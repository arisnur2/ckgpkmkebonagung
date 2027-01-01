# Panduan Menghubungkan SIM-CKG Puskesmas Kebonagung ke GitHub, Cloudflare Worker & D1

Repositori ini sudah siap pakai untuk dihubungkan dari **GitHub** ke **Cloudflare Workers** dengan database **Cloudflare D1**.

> **Catatan Akun Email:** Akun Cloudflare sepenuhnya terpisah dari akun AI Studio maupun GitHub. Anda bebas mendaftar atau login ke **dash.cloudflare.com** menggunakan email lain (misalnya email resmi Puskesmas).

## 1. Push ke GitHub
1. Hubungkan proyek ini ke repositori GitHub Anda.
2. Pastikan file berikut ikut ter-push:
   - `wrangler.toml`
   - `d1/schema.sql`
   - `d1/seed.sql`
   - `worker/index.ts`
   - `src/` dan `package.json`

## 2. Login ke Akun Cloudflare Pilihan Anda & Inisialisasi D1
Jalankan perintah berikut dari terminal lokal setelah `npm install`:

```bash
# 0. Login ke akun Cloudflare memakai email pilihan Anda
npx wrangler logout
npx wrangler login

# 1. Buat database D1
npx wrangler d1 create sim-ckg-kebonagung

# 2. Salin database_id dari output di atas ke file wrangler.toml

# 3. Buat seluruh tabel (users, sessions, activities, agendas, village_targets)
npx wrangler d1 execute sim-ckg-kebonagung --remote --file=./d1/schema.sql

# 4. Masukkan data target awal 12 desa wilayah kerja Puskesmas Kebonagung
npx wrangler d1 execute sim-ckg-kebonagung --remote --file=./d1/seed.sql
```

## 3. Atur Secret Kredensial (Wajib Sebelum Produksi)
Jangan menyimpan password di dalam kode sumber atau `wrangler.toml`. Simpan melalui secret Cloudflare:

```bash
npx wrangler secret put SESSION_SECRET
npx wrangler secret put SEED_ADMIN_PASSWORD
npx wrangler secret put SEED_PJ_PASSWORD
npx wrangler secret put SEED_STAFF_PASSWORD
```

Akun awal yang akan dibuat otomatis saat database `users` masih kosong:
- **Admin**: `SEED_ADMIN_USER` (`kebonagung.tu@gmail.com`) dengan password dari `SEED_ADMIN_PASSWORD`
- **PJ CKG**: `SEED_PJ_USER` (`pjckg`) dengan password dari `SEED_PJ_PASSWORD`
- **Karyawan**: `SEED_STAFF_USER` (`ckgpkm`) dengan password dari `SEED_STAFF_PASSWORD`

## 4. Build & Deploy ke Cloudflare Workers
```bash
npm run build
npx wrangler deploy
```

Atau hubungkan repositori GitHub langsung melalui **Cloudflare Dashboard → Workers & Pages → Create → Connect to Git**, dengan build command `npm run build` dan binding D1 bernama `DB`.
