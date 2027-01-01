-- Seed Awal Target Tahunan 12 Desa Wilayah Kerja UPT Puskesmas Kebonagung, Kabupaten Pacitan
-- Jalankan setelah schema.sql:
-- npx wrangler d1 execute sim-ckg-kebonagung --remote --file=./d1/seed.sql
--
-- Catatan Akun Login Awal:
-- Worker akan otomatis membuat akun Admin, PJ CKG, & Karyawan awal (terenkripsi PBKDF2-SHA256)
-- saat tabel `users` masih kosong menggunakan environment variable / secret:
--   SEED_ADMIN_USER, SEED_ADMIN_PASSWORD, SEED_PJ_USER, SEED_PJ_PASSWORD, SEED_STAFF_USER, SEED_STAFF_PASSWORD

INSERT OR IGNORE INTO village_targets (desa, tahun, target_masyarakat, target_instansi, target_sekolah, target_pondok) VALUES
  ('Banjarjo', 2027, 200, 45, 120, 40),
  ('Gawang', 2027, 260, 80, 180, 60),
  ('Kalipelus', 2027, 200, 45, 120, 40),
  ('Karanganyar', 2027, 160, 30, 90, 25),
  ('Karangnongko', 2027, 180, 30, 110, 25),
  ('Katipugal', 2027, 140, 30, 90, 25),
  ('Kebonagung', 2027, 260, 80, 180, 60),
  ('Klesem', 2027, 160, 30, 90, 25),
  ('Mantren', 2027, 180, 30, 110, 25),
  ('Plumbungan', 2027, 140, 30, 90, 25),
  ('Purwoasri', 2027, 260, 80, 180, 60),
  ('Sidomulyo', 2027, 200, 45, 120, 40);
