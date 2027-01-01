-- Skema Database Cloudflare D1 (SQLite)
-- SIM-CKG UPT Puskesmas Kebonagung, Kabupaten Pacitan

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  user_id TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin', 'pj_ckg', 'karyawan')) DEFAULT 'karyawan',
  jabatan TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK(status IN ('Aktif', 'Nonaktif')) DEFAULT 'Aktif',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS activities (
  id TEXT PRIMARY KEY,
  kategori TEXT NOT NULL CHECK(kategori IN ('masyarakat', 'instansi', 'sekolah', 'pondok')),
  tanggal TEXT NOT NULL,
  desa TEXT NOT NULL,
  tempat_masyarakat_type TEXT,
  tempat_masyarakat_custom TEXT,
  tempat_instansi TEXT,
  nama_sekolah TEXT,
  alamat_sekolah TEXT,
  jenjang_sekolah TEXT,
  nama_pondok TEXT,
  alamat_pondok TEXT,
  sasaran INTEGER NOT NULL DEFAULT 0,
  peserta_hadir INTEGER NOT NULL DEFAULT 0,
  petugas_ckg TEXT NOT NULL,
  catatan TEXT NOT NULL DEFAULT '',
  created_by_user_id TEXT NOT NULL,
  created_by_name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_activities_tanggal ON activities(tanggal);
CREATE INDEX IF NOT EXISTS idx_activities_desa ON activities(desa);
CREATE INDEX IF NOT EXISTS idx_activities_kategori ON activities(kategori);

CREATE TABLE IF NOT EXISTS agendas (
  id TEXT PRIMARY KEY,
  judul TEXT NOT NULL,
  kategori TEXT NOT NULL CHECK(kategori IN ('masyarakat', 'instansi', 'sekolah', 'pondok')),
  tanggal TEXT NOT NULL,
  waktu_mulai TEXT NOT NULL DEFAULT '08:00',
  waktu_selesai TEXT NOT NULL DEFAULT '12:00',
  desa TEXT NOT NULL,
  tempat TEXT NOT NULL,
  nama_instansi TEXT,
  nama_sekolah TEXT,
  nama_pondok TEXT,
  alamat TEXT NOT NULL DEFAULT '',
  estimasi_sasaran INTEGER NOT NULL DEFAULT 0,
  petugas_rencana TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK(status IN ('Terjadwal', 'Berlangsung', 'Selesai', 'Dibatalkan')) DEFAULT 'Terjadwal',
  keterangan TEXT NOT NULL DEFAULT '',
  linked_activity_id TEXT,
  created_by_user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_agendas_tanggal ON agendas(tanggal);

CREATE TABLE IF NOT EXISTS village_targets (
  desa TEXT PRIMARY KEY,
  tahun INTEGER NOT NULL,
  target_masyarakat INTEGER NOT NULL DEFAULT 0,
  target_instansi INTEGER NOT NULL DEFAULT 0,
  target_sekolah INTEGER NOT NULL DEFAULT 0,
  target_pondok INTEGER NOT NULL DEFAULT 0
);
