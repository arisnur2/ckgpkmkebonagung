import 'dotenv/config';
import express from 'express';
import cookieParser from 'cookie-parser';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(__dirname, 'data');
const DB_PATH = path.resolve(DATA_DIR, 'ckg_store.json');
const SESSION_COOKIE_NAME = 'ckg_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

// Session signing secret held in memory fallback if env not set
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const DESA_LIST = [
  'Banjarjo',
  'Gawang',
  'Kalipelus',
  'Karanganyar',
  'Karangnongko',
  'Katipugal',
  'Kebonagung',
  'Klesem',
  'Mantren',
  'Plumbungan',
  'Purwoasri',
  'Sidomulyo',
] as const;

const MASYARAKAT_PLACE_LIST = [
  'ILP',
  'Posyandu Balita',
  'Posyandu Lansia',
  'Posyandu Remaja',
  'Pertemuan',
  'Pos UKK',
  'Balai Desa',
  'Dusun',
  'RT/RW',
  'Pustu',
  'Polindes',
  'Lainnya',
] as const;

type UserRole = 'admin' | 'pj_ckg' | 'karyawan';
type CkgCategory = 'masyarakat' | 'instansi' | 'sekolah' | 'pondok';
type MasyarakatPlaceType = (typeof MASYARAKAT_PLACE_LIST)[number];
type AgendaStatus = 'Terjadwal' | 'Berlangsung' | 'Selesai' | 'Dibatalkan';

interface StoredUser {
  id: string;
  nama: string;
  userId: string;
  passwordHash: string;
  passwordSalt: string;
  role: UserRole;
  jabatan: string;
  unit: string;
  status: 'Aktif' | 'Nonaktif';
  createdAt: string;
  updatedAt: string;
}

interface StoredSession {
  tokenHash: string;
  userId: string;
  expiresAt: number;
  createdAt: string;
}

interface StoredActivity {
  id: string;
  kategori: CkgCategory;
  tanggal: string;
  desa: string;
  tempatMasyarakatType?: MasyarakatPlaceType | null;
  tempatMasyarakatCustom?: string | null;
  tempatInstansi?: string | null;
  namaSekolah?: string | null;
  alamatSekolah?: string | null;
  jenjangSekolah?: string | null;
  namaPondok?: string | null;
  alamatPondok?: string | null;
  sasaran: number;
  pesertaHadir: number;
  petugasCkg: string;
  catatan: string;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredAgenda {
  id: string;
  judul: string;
  kategori: CkgCategory;
  tanggal: string;
  waktuMulai: string;
  waktuSelesai: string;
  desa: string;
  tempat: string;
  namaInstansi?: string | null;
  namaSekolah?: string | null;
  namaPondok?: string | null;
  alamat: string;
  estimasiSasaran: number;
  petugasRencana: string;
  status: AgendaStatus;
  keterangan: string;
  linkedActivityId?: string | null;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredTarget {
  desa: string;
  tahun: number;
  targetMasyarakat: number;
  targetInstansi: number;
  targetSekolah: number;
  targetPondok: number;
}

interface DatabaseSchema {
  users: StoredUser[];
  sessions: StoredSession[];
  activities: StoredActivity[];
  agendas: StoredAgenda[];
  villageTargets: StoredTarget[];
}

function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

function verifyPassword(password: string, storedHash: string, storedSalt: string): boolean {
  const derived = crypto.scryptSync(password, storedSalt, 64);
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function hashToken(rawToken: string): string {
  return crypto.createHmac('sha256', SESSION_SECRET).update(rawToken).digest('hex');
}

function toPublicUser(u: StoredUser) {
  return {
    id: u.id,
    nama: u.nama,
    userId: u.userId,
    role: u.role,
    jabatan: u.jabatan,
    unit: u.unit,
    status: u.status,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}

function normalizeUserId(value: string): string {
  return value.trim().toLowerCase();
}

function createSeedDatabase(): DatabaseSchema {
  const now = new Date().toISOString();

  // Default accounts requested by Puskesmas Kebonagung (hashed immediately via scrypt)
  const adminUserId = normalizeUserId(process.env.SEED_ADMIN_USER || 'kebonagung.tu@gmail.com');
  const adminPass = process.env.SEED_ADMIN_PASSWORD || 'pkmkba1234';
  const adminHashed = hashPassword(adminPass);

  const pjUserId = normalizeUserId(process.env.SEED_PJ_USER || 'pjckg');
  const pjPass = process.env.SEED_PJ_PASSWORD || 'pkm1234';
  const pjHashed = hashPassword(pjPass);

  const staffUserId = normalizeUserId(process.env.SEED_STAFF_USER || 'ckgpkm');
  const staffPass = process.env.SEED_STAFF_PASSWORD || 'pkm1234';
  const staffHashed = hashPassword(staffPass);

  const seedUsers: StoredUser[] = [
    {
      id: 'usr-admin-1',
      nama: 'Admin TU Puskesmas Kebonagung',
      userId: adminUserId,
      passwordHash: adminHashed.hash,
      passwordSalt: adminHashed.salt,
      role: 'admin',
      jabatan: 'Kepala Tata Usaha / Admin SIM-CKG',
      unit: 'Tata Usaha',
      status: 'Aktif',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'usr-pj-1',
      nama: 'PJ CKG Puskesmas Kebonagung',
      userId: pjUserId,
      passwordHash: pjHashed.hash,
      passwordSalt: pjHashed.salt,
      role: 'pj_ckg',
      jabatan: 'Penanggung Jawab CKG',
      unit: 'Promosi Kesehatan & PTM',
      status: 'Aktif',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'usr-staff-1',
      nama: 'Tim Petugas CKG Puskesmas',
      userId: staffUserId,
      passwordHash: staffHashed.hash,
      passwordSalt: staffHashed.salt,
      role: 'karyawan',
      jabatan: 'Petugas Lapangan CKG',
      unit: 'Promosi Kesehatan & PTM',
      status: 'Aktif',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'usr-staff-2',
      nama: 'dr. Hendra Prasetyo',
      userId: 'hendra.dr',
      passwordHash: '',
      passwordSalt: '',
      role: 'karyawan',
      jabatan: 'Dokter Umum',
      unit: 'Poli Umum & CKG',
      status: 'Aktif',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'usr-staff-3',
      nama: 'Siti Rahmawati, A.Md.Keb',
      userId: 'siti.bidan',
      passwordHash: '',
      passwordSalt: '',
      role: 'karyawan',
      jabatan: 'Bidan Desa',
      unit: 'KIA / Kebidanan',
      status: 'Aktif',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'usr-staff-4',
      nama: 'Budi Santoso, S.Kep.Ns',
      userId: 'budi.perawat',
      passwordHash: '',
      passwordSalt: '',
      role: 'karyawan',
      jabatan: 'Perawat Penyelia',
      unit: 'PTM & Lansia',
      status: 'Aktif',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'usr-staff-5',
      nama: 'Dewi Lestari, A.Md.Gz',
      userId: 'dewi.gizi',
      passwordHash: '',
      passwordSalt: '',
      role: 'karyawan',
      jabatan: 'Nutrisionis',
      unit: 'Gizi & UKS',
      status: 'Aktif',
      createdAt: now,
      updatedAt: now,
    },
  ];

  // Assign salted scrypt hashes for extra seeded employee accounts
  const fixPassword = (u: StoredUser, raw: string) => {
    const h = hashPassword(raw);
    u.passwordHash = h.hash;
    u.passwordSalt = h.salt;
  };
  fixPassword(seedUsers[3], staffPass);
  fixPassword(seedUsers[4], staffPass);
  fixPassword(seedUsers[5], staffPass);
  fixPassword(seedUsers[6], staffPass);

  const currentYear = new Date().getFullYear();

  const villageTargets: StoredTarget[] = DESA_LIST.map((desa, idx) => {
    const isCore = desa === 'Kebonagung' || desa === 'Purwoasri' || desa === 'Gawang';
    const isHigh = desa === 'Banjarjo' || desa === 'Sidomulyo' || desa === 'Kalipelus';
    return {
      desa,
      tahun: currentYear,
      targetMasyarakat: isCore ? 260 : isHigh ? 200 : 140 + (idx % 3) * 20,
      targetInstansi: isCore ? 80 : isHigh ? 45 : 30,
      targetSekolah: isCore ? 180 : isHigh ? 120 : 90 + (idx % 2) * 20,
      targetPondok: isCore ? 60 : isHigh ? 40 : 25,
    };
  });

  const pad = (n: number) => String(n).padStart(2, '0');
  const y = currentYear;

  const activities: StoredActivity[] = [
    {
      id: 'act-1',
      kategori: 'masyarakat',
      tanggal: `${y}-01-08`,
      desa: 'Kebonagung',
      tempatMasyarakatType: 'ILP',
      tempatMasyarakatCustom: 'Pendopo Balai Desa Kebonagung',
      sasaran: 120,
      pesertaHadir: 108,
      petugasCkg: 'dr. Hendra Prasetyo, Budi Santoso, S.Kep.Ns, Siti Rahmawati, A.Md.Keb',
      catatan: 'Layanan CKG terintegrasi ILP (hipertensi, DM, dan kolesterol).',
      createdByUserId: staffUserId,
      createdByName: 'Tim Petugas CKG Puskesmas',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'act-2',
      kategori: 'instansi',
      tanggal: `${y}-01-12`,
      desa: 'Kebonagung',
      tempatInstansi: 'Kantor Kecamatan Kebonagung',
      sasaran: 45,
      pesertaHadir: 42,
      petugasCkg: 'dr. Hendra Prasetyo, Dewi Lestari, A.Md.Gz',
      catatan: 'Pemeriksaan ASN dan perangkat kecamatan.',
      createdByUserId: staffUserId,
      createdByName: 'Tim Petugas CKG Puskesmas',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'act-3',
      kategori: 'sekolah',
      tanggal: `${y}-01-15`,
      desa: 'Kebonagung',
      namaSekolah: 'SDN 1 Kebonagung',
      alamatSekolah: 'Jl. Raya Kebonagung RT 02 RW 01, Desa Kebonagung',
      jenjangSekolah: 'SD/MI',
      sasaran: 110,
      pesertaHadir: 104,
      petugasCkg: 'Dewi Lestari, A.Md.Gz, Siti Rahmawati, A.Md.Keb',
      catatan: 'Pemeriksaan kesehatan gigi, mata, dan status gizi siswa.',
      createdByUserId: staffUserId,
      createdByName: 'Tim Petugas CKG Puskesmas',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'act-4',
      kategori: 'masyarakat',
      tanggal: `${y}-01-20`,
      desa: 'Purwoasri',
      tempatMasyarakatType: 'Posyandu Lansia',
      tempatMasyarakatCustom: 'Pustu Purwoasri',
      sasaran: 150,
      pesertaHadir: 132,
      petugasCkg: 'Budi Santoso, S.Kep.Ns, Bidan Desa Purwoasri',
      catatan: 'Antusiasme masyarakat dusun Krajan dan Tengah sangat baik.',
      createdByUserId: staffUserId,
      createdByName: 'Tim Petugas CKG Puskesmas',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'act-5',
      kategori: 'masyarakat',
      tanggal: `${y}-02-04`,
      desa: 'Gawang',
      tempatMasyarakatType: 'Posyandu Balita',
      tempatMasyarakatCustom: 'Polindes Gawang',
      sasaran: 140,
      pesertaHadir: 118,
      petugasCkg: 'dr. Hendra Prasetyo, Siti Rahmawati, A.Md.Keb',
      catatan: 'Skrining tumbuh kembang balita dan ibu pendamping.',
      createdByUserId: staffUserId,
      createdByName: 'Tim Petugas CKG Puskesmas',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'act-6',
      kategori: 'sekolah',
      tanggal: `${y}-02-11`,
      desa: 'Purwoasri',
      namaSekolah: 'SMPN 1 Kebonagung',
      alamatSekolah: 'Jl. Pacitan–Lorok Km 9, Desa Purwoasri, Kebonagung',
      jenjangSekolah: 'SMP/MTs',
      sasaran: 165,
      pesertaHadir: 156,
      petugasCkg: 'dr. Hendra Prasetyo, Dewi Lestari, A.Md.Gz, Budi Santoso, S.Kep.Ns',
      catatan: 'Skrining anemia remaja putri dan kesehatan indera.',
      createdByUserId: staffUserId,
      createdByName: 'Tim Petugas CKG Puskesmas',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'act-7',
      kategori: 'masyarakat',
      tanggal: `${y}-02-18`,
      desa: 'Banjarjo',
      tempatMasyarakatType: 'Posyandu Remaja',
      tempatMasyarakatCustom: 'Dusun Krajan Banjarjo',
      sasaran: 110,
      pesertaHadir: 89,
      petugasCkg: 'Siti Rahmawati, A.Md.Keb, Kader Posyandu Banjarjo',
      catatan: 'Kegiatan terintegrasi Posyandu Remaja & PTM.',
      createdByUserId: staffUserId,
      createdByName: 'Tim Petugas CKG Puskesmas',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'act-8',
      kategori: 'masyarakat',
      tanggal: `${y}-03-03`,
      desa: 'Sidomulyo',
      tempatMasyarakatType: 'Pertemuan',
      tempatMasyarakatCustom: 'Pertemuan RT 03 / RW 02 Dukuh Wetan',
      sasaran: 95,
      pesertaHadir: 82,
      petugasCkg: 'Budi Santoso, S.Kep.Ns, Perawat Pustu Sidomulyo',
      catatan: 'CKG terpadu pada pertemuan rutin warga.',
      createdByUserId: staffUserId,
      createdByName: 'Tim Petugas CKG Puskesmas',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'act-9',
      kategori: 'instansi',
      tanggal: `${y}-03-09`,
      desa: 'Purwoasri',
      tempatInstansi: 'Polsek Kebonagung',
      sasaran: 35,
      pesertaHadir: 31,
      petugasCkg: 'dr. Hendra Prasetyo, Budi Santoso, S.Kep.Ns',
      catatan: 'Pemeriksaan berkala anggota Polsek.',
      createdByUserId: staffUserId,
      createdByName: 'Tim Petugas CKG Puskesmas',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'act-10',
      kategori: 'masyarakat',
      tanggal: `${y}-03-17`,
      desa: 'Karanganyar',
      tempatMasyarakatType: 'Pos UKK',
      tempatMasyarakatCustom: 'Kelompok Tani & Pengrajin Karanganyar',
      sasaran: 110,
      pesertaHadir: 86,
      petugasCkg: 'Siti Rahmawati, A.Md.Keb, Dewi Lestari, A.Md.Gz',
      catatan: 'CKG kesehatan kerja untuk pekerja informal desa.',
      createdByUserId: staffUserId,
      createdByName: 'Tim Petugas CKG Puskesmas',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'act-11',
      kategori: 'sekolah',
      tanggal: `${y}-04-06`,
      desa: 'Gawang',
      namaSekolah: 'SDN 2 Gawang',
      alamatSekolah: 'Dusun Gawang Tengah RT 01 RW 03, Desa Gawang',
      jenjangSekolah: 'SD/MI',
      sasaran: 92,
      pesertaHadir: 86,
      petugasCkg: 'Dewi Lestari, A.Md.Gz, Perawat UKS',
      catatan: 'Pemeriksaan kelas 1–6 selesai.',
      createdByUserId: staffUserId,
      createdByName: 'Tim Petugas CKG Puskesmas',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'act-12',
      kategori: 'masyarakat',
      tanggal: `${y}-04-14`,
      desa: 'Kalipelus',
      tempatMasyarakatType: 'ILP',
      tempatMasyarakatCustom: 'Balai Desa Kalipelus',
      sasaran: 140,
      pesertaHadir: 74,
      petugasCkg: 'Budi Santoso, S.Kep.Ns, Bidan Desa Kalipelus',
      catatan: 'Hujan deras mengurangi kehadiran warga dari dusun perbukitan.',
      createdByUserId: staffUserId,
      createdByName: 'Tim Petugas CKG Puskesmas',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'act-13',
      kategori: 'masyarakat',
      tanggal: `${y}-05-05`,
      desa: 'Klesem',
      tempatMasyarakatType: 'Posyandu Lansia',
      tempatMasyarakatCustom: 'Pustu Klesem',
      sasaran: 120,
      pesertaHadir: 48,
      petugasCkg: 'Siti Rahmawati, A.Md.Keb',
      catatan: 'Dijadwalkan ulang untuk dusun atas minggu depan.',
      createdByUserId: staffUserId,
      createdByName: 'Tim Petugas CKG Puskesmas',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'act-14',
      kategori: 'instansi',
      tanggal: `${y}-05-12`,
      desa: 'Sidomulyo',
      tempatInstansi: 'Koramil 0801/02 Kebonagung',
      sasaran: 30,
      pesertaHadir: 27,
      petugasCkg: 'dr. Hendra Prasetyo, Budi Santoso, S.Kep.Ns',
      catatan: 'Layanan CKG terpadu TNI/Polri.',
      createdByUserId: staffUserId,
      createdByName: 'Tim Petugas CKG Puskesmas',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'act-15',
      kategori: 'masyarakat',
      tanggal: `${y}-05-20`,
      desa: 'Mantren',
      tempatMasyarakatType: 'Lainnya',
      tempatMasyarakatCustom: 'Halaman Masjid Al-Ikhlas Mantren',
      sasaran: 100,
      pesertaHadir: 64,
      petugasCkg: 'dr. Hendra Prasetyo, Bidan Desa Mantren',
      catatan: 'CKG terintegrasi pengajian rutin warga.',
      createdByUserId: staffUserId,
      createdByName: 'Tim Petugas CKG Puskesmas',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'act-16',
      kategori: 'pondok',
      tanggal: `${y}-05-24`,
      desa: 'Kebonagung',
      namaPondok: 'Pondok Pesantren Al-Falah Kebonagung',
      alamatPondok: 'Dusun Krajan RT 03 RW 02, Desa Kebonagung',
      sasaran: 85,
      pesertaHadir: 78,
      petugasCkg: 'dr. Hendra Prasetyo, Budi Santoso, S.Kep.Ns, Dewi Lestari, A.Md.Gz',
      catatan: 'Skrining kesehatan santri, anemia, kesehatan kulit, dan PHBS pondok.',
      createdByUserId: staffUserId,
      createdByName: 'Tim Petugas CKG Puskesmas',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const today = new Date();
  const futureDate = (daysAhead: number) => {
    const d = new Date(today.getTime() + daysAhead * 86400000);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };

  const agendas: StoredAgenda[] = [
    {
      id: 'agd-1',
      judul: 'CKG Masyarakat Desa Plumbungan',
      kategori: 'masyarakat',
      tanggal: futureDate(3),
      waktuMulai: '08:00',
      waktuSelesai: '12:00',
      desa: 'Plumbungan',
      tempat: 'Balai Desa Plumbungan',
      alamat: 'Jl. Poros Desa Plumbungan, Kec. Kebonagung',
      estimasiSasaran: 140,
      petugasRencana: 'dr. Hendra Prasetyo, Budi Santoso, S.Kep.Ns, Kader Plumbungan',
      status: 'Terjadwal',
      keterangan: 'Bawa alat cek GDS, asam urat, kolesterol dan tensimeter digital.',
      linkedActivityId: null,
      createdByUserId: adminUserId,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'agd-2',
      judul: 'CKG Sekolah MTs Negeri Kebonagung',
      kategori: 'sekolah',
      tanggal: futureDate(6),
      waktuMulai: '08:30',
      waktuSelesai: '11:30',
      desa: 'Kebonagung',
      tempat: 'MTs Negeri Kebonagung',
      namaSekolah: 'MTs Negeri Kebonagung',
      alamat: 'Jl. Raya Kebonagung Km 2, Desa Kebonagung',
      estimasiSasaran: 180,
      petugasRencana: 'Dewi Lestari, A.Md.Gz, Siti Rahmawati, A.Md.Keb',
      status: 'Terjadwal',
      keterangan: 'Koordinasi dengan guru UKS untuk jadwal per kelas.',
      linkedActivityId: null,
      createdByUserId: adminUserId,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'agd-3',
      judul: 'CKG Instansi KUA & Kantor Desa Karangnongko',
      kategori: 'instansi',
      tanggal: futureDate(10),
      waktuMulai: '09:00',
      waktuSelesai: '12:00',
      desa: 'Karangnongko',
      tempat: 'Kantor Desa Karangnongko',
      namaInstansi: 'Kantor Desa Karangnongko',
      alamat: 'Dusun Krajan, Desa Karangnongko, Kebonagung',
      estimasiSasaran: 40,
      petugasRencana: 'dr. Hendra Prasetyo, Budi Santoso, S.Kep.Ns',
      status: 'Terjadwal',
      keterangan: 'Peserta perangkat desa, staf KUA, dan BPD.',
      linkedActivityId: null,
      createdByUserId: adminUserId,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'agd-4',
      judul: 'CKG Posyandu Lansia Desa Katipugal',
      kategori: 'masyarakat',
      tanggal: futureDate(14),
      waktuMulai: '08:00',
      waktuSelesai: '11:30',
      desa: 'Katipugal',
      tempat: 'Posyandu Lansia Katipugal',
      alamat: 'Dusun Krajan, Desa Katipugal, Kebonagung',
      estimasiSasaran: 90,
      petugasRencana: 'Siti Rahmawati, A.Md.Keb, Kader Lansia',
      status: 'Terjadwal',
      keterangan: 'Skrining PTM lansia dan penyuluhan gizi.',
      linkedActivityId: null,
      createdByUserId: staffUserId,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'agd-5',
      judul: 'CKG ILP Balai Desa Kebonagung',
      kategori: 'masyarakat',
      tanggal: `${y}-01-08`,
      waktuMulai: '08:00',
      waktuSelesai: '12:00',
      desa: 'Kebonagung',
      tempat: 'Balai Desa Kebonagung',
      alamat: 'Jl. Raya Kebonagung No. 5',
      estimasiSasaran: 120,
      petugasRencana: 'dr. Hendra Prasetyo, Budi Santoso, S.Kep.Ns, Siti Rahmawati, A.Md.Keb',
      status: 'Selesai',
      keterangan: 'Telah terealisasi dan tercatat pada data kegiatan.',
      linkedActivityId: 'act-1',
      createdByUserId: adminUserId,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'agd-6',
      judul: 'CKG Pondok Pesantren Nurul Huda',
      kategori: 'pondok',
      tanggal: futureDate(18),
      waktuMulai: '08:30',
      waktuSelesai: '12:00',
      desa: 'Purwoasri',
      tempat: 'Pondok Pesantren Nurul Huda',
      namaPondok: 'Pondok Pesantren Nurul Huda',
      alamat: 'Dusun Tengah, Desa Purwoasri, Kebonagung',
      estimasiSasaran: 75,
      petugasRencana: 'dr. Hendra Prasetyo, Dewi Lestari, A.Md.Gz',
      status: 'Terjadwal',
      keterangan: 'Koordinasi dengan pengurus pondok untuk pemeriksaan kesehatan santri.',
      linkedActivityId: null,
      createdByUserId: adminUserId,
      createdAt: now,
      updatedAt: now,
    },
  ];

  return {
    users: seedUsers,
    sessions: [],
    activities,
    agendas,
    villageTargets,
  };
}

let db: DatabaseSchema = loadDatabase();

function loadDatabase(): DatabaseSchema {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_PATH)) {
      const seed = createSeedDatabase();
      saveDatabase(seed);
      return seed;
    }
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as DatabaseSchema;
    if (!Array.isArray(parsed.users) || parsed.users.length === 0) {
      const seed = createSeedDatabase();
      saveDatabase(seed);
      return seed;
    }
    // Prune expired sessions and align legacy village records to official 12 villages
    const nowMs = Date.now();
    let changed = false;
    parsed.sessions = (parsed.sessions || []).filter((s) => s.expiresAt > nowMs);

    const validDesaSet = new Set<string>(DESA_LIST);
    const rawTargets = (parsed.villageTargets || []).filter((t) => validDesaSet.has(t.desa));
    const filteredTargets = rawTargets.map((t) => {
      if (typeof t.targetPondok !== 'number') {
        changed = true;
        const isCore = t.desa === 'Kebonagung' || t.desa === 'Purwoasri' || t.desa === 'Gawang';
        const isHigh = t.desa === 'Banjarjo' || t.desa === 'Sidomulyo' || t.desa === 'Kalipelus';
        return { ...t, targetPondok: isCore ? 60 : isHigh ? 40 : 25 };
      }
      return t;
    });
    if (rawTargets.length !== (parsed.villageTargets || []).length || filteredTargets.length < DESA_LIST.length) {
      const currentYear = new Date().getFullYear();
      const targetMap = new Map(filteredTargets.map((t) => [t.desa, t]));
      parsed.villageTargets = DESA_LIST.map((desa, idx) => {
        const existing = targetMap.get(desa);
        if (existing) return existing;
        const isCore = desa === 'Kebonagung' || desa === 'Purwoasri' || desa === 'Gawang';
        const isHigh = desa === 'Banjarjo' || desa === 'Sidomulyo' || desa === 'Kalipelus';
        return {
          desa,
          tahun: currentYear,
          targetMasyarakat: isCore ? 260 : isHigh ? 200 : 140 + (idx % 3) * 20,
          targetInstansi: isCore ? 80 : isHigh ? 45 : 30,
          targetSekolah: isCore ? 180 : isHigh ? 120 : 90 + (idx % 2) * 20,
          targetPondok: isCore ? 60 : isHigh ? 40 : 25,
        };
      });
      changed = true;
    } else {
      parsed.villageTargets = filteredTargets;
    }

    const filteredActivities = (parsed.activities || []).filter((a) => validDesaSet.has(a.desa));
    if (filteredActivities.length !== (parsed.activities || []).length) {
      parsed.activities = filteredActivities;
      changed = true;
    }

    const filteredAgendas = (parsed.agendas || [])
      .filter((ag) => validDesaSet.has(ag.desa))
      .map((ag) => {
        if (ag.kategori === 'sekolah' && !ag.namaSekolah) {
          changed = true;
          return { ...ag, namaSekolah: ag.tempat };
        }
        if (ag.kategori === 'pondok' && !ag.namaPondok) {
          changed = true;
          return { ...ag, namaPondok: ag.tempat };
        }
        if (ag.kategori === 'instansi' && !ag.namaInstansi) {
          changed = true;
          return { ...ag, namaInstansi: ag.tempat };
        }
        return ag;
      });
    if (filteredAgendas.length !== (parsed.agendas || []).length) {
      changed = true;
    }
    parsed.agendas = filteredAgendas;

    // Ensure PJ CKG account exists and upgrade legacy default karyawan password if unchanged
    const pjUserId = normalizeUserId(process.env.SEED_PJ_USER || 'pjckg');
    const pjPass = process.env.SEED_PJ_PASSWORD || 'pkm1234';
    if (!parsed.users.some((u) => normalizeUserId(u.userId) === pjUserId)) {
      const pjHashed = hashPassword(pjPass);
      const isoNow = new Date().toISOString();
      parsed.users.push({
        id: 'usr-pj-1',
        nama: 'PJ CKG Puskesmas Kebonagung',
        userId: pjUserId,
        passwordHash: pjHashed.hash,
        passwordSalt: pjHashed.salt,
        role: 'pj_ckg',
        jabatan: 'Penanggung Jawab CKG',
        unit: 'Promosi Kesehatan & PTM',
        status: 'Aktif',
        createdAt: isoNow,
        updatedAt: isoNow,
      });
      changed = true;
    }

    const staffUserId = normalizeUserId(process.env.SEED_STAFF_USER || 'ckgpkm');
    const staffPass = process.env.SEED_STAFF_PASSWORD || 'pkm1234';
    const staffIdx = parsed.users.findIndex((u) => normalizeUserId(u.userId) === staffUserId);
    if (staffIdx !== -1) {
      const su = parsed.users[staffIdx];
      if (su.passwordHash && su.passwordSalt && verifyPassword('ckg1234', su.passwordHash, su.passwordSalt)) {
        const updatedHash = hashPassword(staffPass);
        parsed.users[staffIdx] = {
          ...su,
          passwordHash: updatedHash.hash,
          passwordSalt: updatedHash.salt,
          updatedAt: new Date().toISOString(),
        };
        parsed.sessions = parsed.sessions.filter((s) => normalizeUserId(s.userId) !== staffUserId);
        changed = true;
      }
    } else {
      const staffHashed = hashPassword(staffPass);
      const isoNow = new Date().toISOString();
      parsed.users.push({
        id: 'usr-staff-1',
        nama: 'Tim Petugas CKG Puskesmas',
        userId: staffUserId,
        passwordHash: staffHashed.hash,
        passwordSalt: staffHashed.salt,
        role: 'karyawan',
        jabatan: 'Petugas Lapangan CKG',
        unit: 'Promosi Kesehatan & PTM',
        status: 'Aktif',
        createdAt: isoNow,
        updatedAt: isoNow,
      });
      changed = true;
    }

    if (changed) {
      saveDatabase(parsed);
    }
    return parsed;
  } catch (err) {
    console.error('Failed to read database, initializing fresh store:', err);
    const seed = createSeedDatabase();
    saveDatabase(seed);
    return seed;
  }
}

function saveDatabase(data: DatabaseSchema) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, DB_PATH);
}

function isHttpsRequest(req: express.Request): boolean {
  const xfProto = req.headers['x-forwarded-proto'];
  if (typeof xfProto === 'string' && xfProto.split(',')[0].trim() === 'https') {
    return true;
  }
  return Boolean(req.secure);
}

function setSessionCookie(req: express.Request, res: express.Response, rawToken: string) {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: express.Request, res: express.Response) {
  const secure = isHttpsRequest(req);
  const parts = [`${SESSION_COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function extractToken(req: express.Request): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const t = authHeader.slice(7).trim();
    if (t) return { token: t, viaCookie: false };
  }
  const cookieVal = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof cookieVal === 'string' && cookieVal.trim()) {
    return { token: cookieVal.trim(), viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

interface AuthedRequest extends express.Request {
  currentUser?: StoredUser;
  authViaCookie?: boolean;
  rawToken?: string;
}

function checkCsrfIfCookieMutation(req: AuthedRequest, res: express.Response): boolean {
  if (!req.authViaCookie) return true;
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return true;
  const customHeader = req.headers['x-requested-with'];
  if (customHeader === 'SIM-CKG') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  if (typeof origin === 'string' && typeof host === 'string') {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
    } catch {
      // fall through
    }
  }
  res.status(403).json({ error: 'Permintaan tidak valid (verifikasi asal gagal).' });
  return false;
}

function requireAuth(req: AuthedRequest, res: express.Response, next: express.NextFunction) {
  const { token, viaCookie } = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
    return;
  }
  const tokenHash = hashToken(token);
  const nowMs = Date.now();
  const session = db.sessions.find((s) => s.tokenHash === tokenHash && s.expiresAt > nowMs);
  if (!session) {
    res.status(401).json({ error: 'Sesi login telah berakhir. Silakan login kembali.' });
    return;
  }
  const user = db.users.find((u) => u.userId === session.userId && u.status === 'Aktif');
  if (!user) {
    res.status(401).json({ error: 'Akun tidak aktif atau tidak ditemukan.' });
    return;
  }
  req.currentUser = user;
  req.authViaCookie = viaCookie;
  req.rawToken = token;
  if (!checkCsrfIfCookieMutation(req, res)) return;
  next();
}

function requireAdmin(req: AuthedRequest, res: express.Response, next: express.NextFunction) {
  if (!req.currentUser || req.currentUser.role !== 'admin') {
    res.status(403).json({ error: 'Akses khusus Admin Tata Usaha Puskesmas.' });
    return;
  }
  next();
}

function requireManager(req: AuthedRequest, res: express.Response, next: express.NextFunction) {
  if (!req.currentUser || (req.currentUser.role !== 'admin' && req.currentUser.role !== 'pj_ckg')) {
    res.status(403).json({ error: 'Akses khusus Admin atau PJ CKG Puskesmas.' });
    return;
  }
  next();
}

// Validation schemas
const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'User ID / Email wajib diisi').max(150),
  password: z.string().min(1, 'Password wajib diisi').max(200),
});

const activitySchema = z
  .object({
    kategori: z.enum(['masyarakat', 'instansi', 'sekolah', 'pondok']),
    tanggal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal tidak valid (YYYY-MM-DD)'),
    desa: z.enum(DESA_LIST),
    tempatMasyarakatType: z.enum(MASYARAKAT_PLACE_LIST).nullable().optional(),
    tempatMasyarakatCustom: z.string().trim().max(200).nullable().optional(),
    tempatInstansi: z.string().trim().max(200).nullable().optional(),
    namaSekolah: z.string().trim().max(200).nullable().optional(),
    alamatSekolah: z.string().trim().max(300).nullable().optional(),
    jenjangSekolah: z.string().trim().max(60).nullable().optional(),
    namaPondok: z.string().trim().max(200).nullable().optional(),
    alamatPondok: z.string().trim().max(300).nullable().optional(),
    sasaran: z.coerce.number().int().min(0).max(100000),
    pesertaHadir: z.coerce.number().int().min(0).max(100000),
    petugasCkg: z.string().trim().min(1, 'Nama petugas CKG wajib diisi').max(500),
    catatan: z.string().trim().max(1000).optional().default(''),
  })
  .superRefine((val, ctx) => {
    if (val.kategori === 'masyarakat') {
      if (!val.tempatMasyarakatType) {
        ctx.addIssue({
          code: 'custom',
          path: ['tempatMasyarakatType'],
          message: 'Pilih tempat pelaksanaan CKG Masyarakat',
        });
      }
      if (val.tempatMasyarakatType === 'Lainnya' && !val.tempatMasyarakatCustom?.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['tempatMasyarakatCustom'],
          message: 'Isi nama tempat CKG lainnya',
        });
      }
    } else if (val.kategori === 'instansi') {
      if (!val.tempatInstansi?.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['tempatInstansi'],
          message: 'Tempat/nama instansi CKG wajib diisi',
        });
      }
    } else if (val.kategori === 'sekolah') {
      if (!val.namaSekolah?.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['namaSekolah'],
          message: 'Nama sekolah wajib diisi',
        });
      }
      if (!val.alamatSekolah?.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['alamatSekolah'],
          message: 'Alamat sekolah wajib diisi',
        });
      }
    } else if (val.kategori === 'pondok') {
      if (!val.namaPondok?.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['namaPondok'],
          message: 'Nama pondok wajib diisi',
        });
      }
      if (!val.alamatPondok?.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['alamatPondok'],
          message: 'Alamat pondok wajib diisi',
        });
      }
    }
  });

const agendaSchema = z
  .object({
    judul: z.string().trim().min(1, 'Judul agenda wajib diisi').max(200),
    kategori: z.enum(['masyarakat', 'instansi', 'sekolah', 'pondok']),
    tanggal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal tidak valid'),
    waktuMulai: z.string().trim().max(10).default('08:00'),
    waktuSelesai: z.string().trim().max(10).default('12:00'),
    desa: z.enum(DESA_LIST),
    tempat: z.string().trim().max(200).optional().default(''),
    namaInstansi: z.string().trim().max(200).nullable().optional(),
    namaSekolah: z.string().trim().max(200).nullable().optional(),
    namaPondok: z.string().trim().max(200).nullable().optional(),
    alamat: z.string().trim().max(300).optional().default(''),
    estimasiSasaran: z.coerce.number().int().min(0).max(100000).default(0),
    petugasRencana: z.string().trim().max(500).optional().default(''),
    status: z.enum(['Terjadwal', 'Berlangsung', 'Selesai', 'Dibatalkan']).default('Terjadwal'),
    keterangan: z.string().trim().max(1000).optional().default(''),
  })
  .superRefine((val, ctx) => {
    if (val.kategori === 'instansi') {
      const instansiVal = (val.namaInstansi || val.tempat || '').trim();
      if (!instansiVal) {
        ctx.addIssue({
          code: 'custom',
          path: ['namaInstansi'],
          message: 'Nama Instansi wajib diisi untuk agenda CKG Instansi.',
        });
      }
    } else if (val.kategori === 'sekolah') {
      const sekolahVal = (val.namaSekolah || val.tempat || '').trim();
      if (!sekolahVal) {
        ctx.addIssue({
          code: 'custom',
          path: ['namaSekolah'],
          message: 'Nama Sekolah wajib diisi untuk agenda CKG Sekolah.',
        });
      }
    } else if (val.kategori === 'pondok') {
      const pondokVal = (val.namaPondok || val.tempat || '').trim();
      if (!pondokVal) {
        ctx.addIssue({
          code: 'custom',
          path: ['namaPondok'],
          message: 'Nama Pondok wajib diisi untuk agenda CKG Pondok.',
        });
      }
    } else if (!val.tempat?.trim()) {
      ctx.addIssue({
        code: 'custom',
        path: ['tempat'],
        message: 'Lokasi/tempat wajib diisi.',
      });
    }
  });

const bulkAgendaSchema = z.object({
  rows: z
    .array(
      z.object({
        judul: z.string().trim().max(200).optional().default(''),
        kategori: z.string().trim().optional().default('masyarakat'),
        tanggal: z.string().trim().optional().default(''),
        waktuMulai: z.string().trim().max(10).optional().default('08:00'),
        waktuSelesai: z.string().trim().max(10).optional().default('12:00'),
        desa: z.string().trim().optional().default(''),
        tempat: z.string().trim().max(200).optional().default(''),
        namaInstansi: z.string().trim().max(200).optional().default(''),
        namaSekolah: z.string().trim().max(200).optional().default(''),
        namaPondok: z.string().trim().max(200).optional().default(''),
        alamat: z.string().trim().max(300).optional().default(''),
        estimasiSasaran: z.coerce.number().int().min(0).max(100000).optional().default(0),
        petugasRencana: z.string().trim().max(500).optional().default(''),
        status: z.string().trim().optional().default('Terjadwal'),
        keterangan: z.string().trim().max(1000).optional().default(''),
      }),
    )
    .min(1)
    .max(500),
});

const completeAgendaSchema = z.object({
  tempatMasyarakatType: z.enum(MASYARAKAT_PLACE_LIST).nullable().optional(),
  tempatMasyarakatCustom: z.string().trim().max(200).nullable().optional(),
  sasaran: z.coerce.number().int().min(0).max(100000),
  pesertaHadir: z.coerce.number().int().min(0).max(100000),
  petugasCkg: z.string().trim().min(1, 'Nama petugas CKG wajib diisi').max(500),
  catatan: z.string().trim().max(1000).optional().default(''),
});

const employeeCreateSchema = z.object({
  nama: z.string().trim().min(1, 'Nama wajib diisi').max(150),
  userId: z.string().trim().min(3, 'User ID minimal 3 karakter').max(120),
  password: z.string().min(4, 'Password minimal 4 karakter').max(200),
  jabatan: z.string().trim().max(120).optional().default(''),
  unit: z.string().trim().max(120).optional().default(''),
  role: z.enum(['admin', 'pj_ckg', 'karyawan']).optional().default('karyawan'),
  status: z.enum(['Aktif', 'Nonaktif']).optional().default('Aktif'),
});

const employeeUpdateSchema = z.object({
  nama: z.string().trim().min(1, 'Nama wajib diisi').max(150),
  userId: z.string().trim().min(3, 'User ID minimal 3 karakter').max(120),
  password: z.string().max(200).optional().default(''),
  jabatan: z.string().trim().max(120).optional().default(''),
  unit: z.string().trim().max(120).optional().default(''),
  role: z.enum(['admin', 'pj_ckg', 'karyawan']).optional().default('karyawan'),
  status: z.enum(['Aktif', 'Nonaktif']).optional().default('Aktif'),
});

const targetSchema = z.object({
  targetMasyarakat: z.coerce.number().int().min(0).max(100000),
  targetInstansi: z.coerce.number().int().min(0).max(100000),
  targetSekolah: z.coerce.number().int().min(0).max(100000),
  targetPondok: z.coerce.number().int().min(0).max(100000),
  tahun: z.coerce.number().int().min(2020).max(2050).optional(),
});

const bulkEmployeeSchema = z.object({
  rows: z.array(
    z.object({
      nama: z.string().trim().max(150).optional().default(''),
      userId: z.string().trim().max(120).optional().default(''),
      password: z.string().max(200).optional().default(''),
      jabatan: z.string().trim().max(120).optional().default(''),
      unit: z.string().trim().max(120).optional().default(''),
      role: z.enum(['admin', 'pj_ckg', 'karyawan']).optional().default('karyawan'),
      status: z.enum(['Aktif', 'Nonaktif']).optional().default('Aktif'),
    }),
  ).min(1).max(1000),
  updateExisting: z.boolean().optional().default(true),
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));
  app.use(cookieParser());

  // Security headers (no X-Frame-Options so AI Studio preview iframe works)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // ---- PUBLIC SUMMARY (aggregate only, no personal/auth data) ----
  app.get('/api/public/summary', (_req, res) => {
    const categoryMeta: Array<{ key: CkgCategory; label: string }> = [
      { key: 'masyarakat', label: 'CKG Masyarakat' },
      { key: 'instansi', label: 'CKG Instansi' },
      { key: 'sekolah', label: 'CKG Sekolah' },
      { key: 'pondok', label: 'CKG Pondok' },
    ];
    const tahun = db.villageTargets[0]?.tahun || new Date().getFullYear();
    const totalTarget = db.villageTargets.reduce(
      (sum, t) => sum + t.targetMasyarakat + t.targetInstansi + t.targetSekolah + (t.targetPondok || 0),
      0,
    );
    const totalHadir = db.activities.reduce((sum, a) => sum + a.pesertaHadir, 0);
    const pct = totalTarget > 0 ? Math.round((totalHadir / totalTarget) * 1000) / 10 : 0;
    const desaAktif = new Set(db.activities.map((a) => a.desa)).size;

    const categories = categoryMeta.map(({ key, label }) => {
      const catActs = db.activities.filter((a) => a.kategori === key);
      const hadir = catActs.reduce((s, a) => s + a.pesertaHadir, 0);
      const target = db.villageTargets.reduce((s, t) => {
        if (key === 'masyarakat') return s + t.targetMasyarakat;
        if (key === 'instansi') return s + t.targetInstansi;
        if (key === 'sekolah') return s + t.targetSekolah;
        return s + (t.targetPondok || 0);
      }, 0);
      return {
        key,
        label,
        target,
        hadir,
        kegiatan: catActs.length,
        pct: target > 0 ? Math.round((hadir / target) * 1000) / 10 : 0,
      };
    });

    res.json({
      tahun,
      totalTarget,
      totalHadir,
      pct,
      totalKegiatan: db.activities.length,
      desaAktif,
      totalDesa: DESA_LIST.length,
      categories,
    });
  });

  // ---- AUTH ----
  app.post('/api/auth/login', (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data login tidak valid.' });
      return;
    }
    const identifier = normalizeUserId(parsed.data.identifier);
    const password = parsed.data.password;

    const user = db.users.find((u) => normalizeUserId(u.userId) === identifier);
    if (!user || !verifyPassword(password, user.passwordHash, user.passwordSalt)) {
      res.status(401).json({ error: 'User ID / Email atau password tidak sesuai.' });
      return;
    }
    if (user.status !== 'Aktif') {
      res.status(403).json({ error: 'Akun ini berstatus Nonaktif. Hubungi Admin Tata Usaha.' });
      return;
    }

    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashToken(rawToken);
    const nowMs = Date.now();
    db.sessions = db.sessions.filter((s) => s.expiresAt > nowMs);
    db.sessions.push({
      tokenHash,
      userId: user.userId,
      expiresAt: nowMs + SESSION_TTL_MS,
      createdAt: new Date(nowMs).toISOString(),
    });
    saveDatabase(db);

    setSessionCookie(req, res, rawToken);
    res.json({ token: rawToken, user: toPublicUser(user) });
  });

  app.post('/api/auth/logout', (req: AuthedRequest, res) => {
    const { token } = extractToken(req);
    if (token) {
      const tokenHash = hashToken(token);
      db.sessions = db.sessions.filter((s) => s.tokenHash !== tokenHash);
      saveDatabase(db);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: toPublicUser(req.currentUser!) });
  });

  // ---- ACTIVITIES ----
  app.get('/api/activities', requireAuth, (req, res) => {
    const kategori = typeof req.query.kategori === 'string' ? req.query.kategori : '';
    const desa = typeof req.query.desa === 'string' ? req.query.desa : '';
    const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : '';
    const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    const items = db.activities
      .filter((a) => {
        if (kategori && kategori !== 'semua' && a.kategori !== kategori) return false;
        if (desa && desa !== 'semua' && a.desa !== desa) return false;
        if (startDate && a.tanggal < startDate) return false;
        if (endDate && a.tanggal > endDate) return false;
        if (q) {
          const hay = [
            a.desa,
            a.tempatMasyarakatType || '',
            a.tempatMasyarakatCustom || '',
            a.tempatInstansi || '',
            a.namaSekolah || '',
            a.alamatSekolah || '',
            a.namaPondok || '',
            a.alamatPondok || '',
            a.petugasCkg,
            a.catatan,
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.tanggal === a.tanggal ? b.createdAt.localeCompare(a.createdAt) : b.tanggal.localeCompare(a.tanggal)));

    res.json({ activities: items });
  });

  app.post('/api/activities', requireAuth, (req: AuthedRequest, res) => {
    const parsed = activitySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data kegiatan tidak valid.' });
      return;
    }
    const d = parsed.data;
    const now = new Date().toISOString();
    const record: StoredActivity = {
      id: `act-${crypto.randomUUID().slice(0, 8)}`,
      kategori: d.kategori,
      tanggal: d.tanggal,
      desa: d.desa,
      tempatMasyarakatType: d.kategori === 'masyarakat' ? (d.tempatMasyarakatType || null) : null,
      tempatMasyarakatCustom: d.kategori === 'masyarakat' ? (d.tempatMasyarakatCustom || null) : null,
      tempatInstansi: d.kategori === 'instansi' ? (d.tempatInstansi || null) : null,
      namaSekolah: d.kategori === 'sekolah' ? (d.namaSekolah || null) : null,
      alamatSekolah: d.kategori === 'sekolah' ? (d.alamatSekolah || null) : null,
      jenjangSekolah: d.kategori === 'sekolah' ? (d.jenjangSekolah || null) : null,
      namaPondok: d.kategori === 'pondok' ? (d.namaPondok || null) : null,
      alamatPondok: d.kategori === 'pondok' ? (d.alamatPondok || null) : null,
      sasaran: d.sasaran,
      pesertaHadir: d.pesertaHadir,
      petugasCkg: d.petugasCkg,
      catatan: d.catatan || '',
      createdByUserId: req.currentUser!.userId,
      createdByName: req.currentUser!.nama,
      createdAt: now,
      updatedAt: now,
    };
    db.activities.unshift(record);
    saveDatabase(db);
    res.status(201).json({ activity: record });
  });

  app.put('/api/activities/:id', requireAuth, requireManager, (req: AuthedRequest, res) => {
    const idx = db.activities.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data kegiatan tidak ditemukan.' });
      return;
    }
    const parsed = activitySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data kegiatan tidak valid.' });
      return;
    }
    const d = parsed.data;
    const prev = db.activities[idx];
    const updated: StoredActivity = {
      ...prev,
      kategori: d.kategori,
      tanggal: d.tanggal,
      desa: d.desa,
      tempatMasyarakatType: d.kategori === 'masyarakat' ? (d.tempatMasyarakatType || null) : null,
      tempatMasyarakatCustom: d.kategori === 'masyarakat' ? (d.tempatMasyarakatCustom || null) : null,
      tempatInstansi: d.kategori === 'instansi' ? (d.tempatInstansi || null) : null,
      namaSekolah: d.kategori === 'sekolah' ? (d.namaSekolah || null) : null,
      alamatSekolah: d.kategori === 'sekolah' ? (d.alamatSekolah || null) : null,
      jenjangSekolah: d.kategori === 'sekolah' ? (d.jenjangSekolah || null) : null,
      namaPondok: d.kategori === 'pondok' ? (d.namaPondok || null) : null,
      alamatPondok: d.kategori === 'pondok' ? (d.alamatPondok || null) : null,
      sasaran: d.sasaran,
      pesertaHadir: d.pesertaHadir,
      petugasCkg: d.petugasCkg,
      catatan: d.catatan || '',
      updatedAt: new Date().toISOString(),
    };
    db.activities[idx] = updated;
    saveDatabase(db);
    res.json({ activity: updated });
  });

  app.delete('/api/activities/:id', requireAuth, requireManager, (req: AuthedRequest, res) => {
    const existing = db.activities.find((a) => a.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Data kegiatan tidak ditemukan.' });
      return;
    }
    db.activities = db.activities.filter((a) => a.id !== req.params.id);
    // Unlink any agenda pointing to this activity
    db.agendas = db.agendas.map((ag) =>
      ag.linkedActivityId === req.params.id ? { ...ag, linkedActivityId: null } : ag,
    );
    saveDatabase(db);
    res.json({ ok: true });
  });

  // ---- AGENDAS ----
  app.get('/api/agendas', requireAuth, (req, res) => {
    const kategori = typeof req.query.kategori === 'string' ? req.query.kategori : '';
    const desa = typeof req.query.desa === 'string' ? req.query.desa : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';

    const items = db.agendas
      .filter((ag) => {
        if (kategori && kategori !== 'semua' && ag.kategori !== kategori) return false;
        if (desa && desa !== 'semua' && ag.desa !== desa) return false;
        if (status && status !== 'semua' && ag.status !== status) return false;
        return true;
      })
      .sort((a, b) => a.tanggal.localeCompare(b.tanggal));

    res.json({ agendas: items });
  });

  app.post('/api/agendas', requireAuth, requireManager, (req: AuthedRequest, res) => {
    const parsed = agendaSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data agenda tidak valid.' });
      return;
    }
    const d = parsed.data;
    const now = new Date().toISOString();
    const resolvedNamaInstansi =
      d.kategori === 'instansi' ? (d.namaInstansi || d.tempat || '').trim() : null;
    const resolvedNamaSekolah =
      d.kategori === 'sekolah' ? (d.namaSekolah || d.tempat || '').trim() : null;
    const resolvedNamaPondok =
      d.kategori === 'pondok' ? (d.namaPondok || d.tempat || '').trim() : null;
    const resolvedTempat =
      d.kategori === 'instansi'
        ? resolvedNamaInstansi || ''
        : d.kategori === 'sekolah'
          ? resolvedNamaSekolah || ''
          : d.kategori === 'pondok'
            ? resolvedNamaPondok || ''
            : d.tempat.trim();
    const record: StoredAgenda = {
      id: `agd-${crypto.randomUUID().slice(0, 8)}`,
      judul: d.judul,
      kategori: d.kategori,
      tanggal: d.tanggal,
      waktuMulai: d.waktuMulai,
      waktuSelesai: d.waktuSelesai,
      desa: d.desa,
      tempat: resolvedTempat,
      namaInstansi: resolvedNamaInstansi,
      namaSekolah: resolvedNamaSekolah,
      namaPondok: resolvedNamaPondok,
      alamat: d.alamat || '',
      estimasiSasaran: d.estimasiSasaran,
      petugasRencana: d.petugasRencana || '',
      status: d.status,
      keterangan: d.keterangan || '',
      linkedActivityId: null,
      createdByUserId: req.currentUser!.userId,
      createdAt: now,
      updatedAt: now,
    };
    db.agendas.push(record);
    saveDatabase(db);
    res.status(201).json({ agenda: record });
  });

  app.put('/api/agendas/:id', requireAuth, requireManager, (req: AuthedRequest, res) => {
    const idx = db.agendas.findIndex((ag) => ag.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Agenda tidak ditemukan.' });
      return;
    }
    const parsed = agendaSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data agenda tidak valid.' });
      return;
    }
    const d = parsed.data;
    const resolvedNamaInstansi =
      d.kategori === 'instansi' ? (d.namaInstansi || d.tempat || '').trim() : null;
    const resolvedNamaSekolah =
      d.kategori === 'sekolah' ? (d.namaSekolah || d.tempat || '').trim() : null;
    const resolvedNamaPondok =
      d.kategori === 'pondok' ? (d.namaPondok || d.tempat || '').trim() : null;
    const resolvedTempat =
      d.kategori === 'instansi'
        ? resolvedNamaInstansi || ''
        : d.kategori === 'sekolah'
          ? resolvedNamaSekolah || ''
          : d.kategori === 'pondok'
            ? resolvedNamaPondok || ''
            : d.tempat.trim();
    const updated: StoredAgenda = {
      ...db.agendas[idx],
      ...d,
      tempat: resolvedTempat,
      namaInstansi: resolvedNamaInstansi,
      namaSekolah: resolvedNamaSekolah,
      namaPondok: resolvedNamaPondok,
      updatedAt: new Date().toISOString(),
    };
    db.agendas[idx] = updated;
    saveDatabase(db);
    res.json({ agenda: updated });
  });

  app.delete('/api/agendas/:id', requireAuth, requireManager, (req: AuthedRequest, res) => {
    const exists = db.agendas.some((ag) => ag.id === req.params.id);
    if (!exists) {
      res.status(404).json({ error: 'Agenda tidak ditemukan.' });
      return;
    }
    db.agendas = db.agendas.filter((ag) => ag.id !== req.params.id);
    saveDatabase(db);
    res.json({ ok: true });
  });

  app.post('/api/agendas/bulk-import', requireAuth, requireManager, (req: AuthedRequest, res) => {
    const parsed = bulkAgendaSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Format file jadwal CKG tidak valid.' });
      return;
    }

    const validDesaMap = new Map(DESA_LIST.map((d) => [d.toLowerCase(), d]));
    const validStatuses: Record<string, AgendaStatus> = {
      terjadwal: 'Terjadwal',
      berlangsung: 'Berlangsung',
      selesai: 'Selesai',
      dibatalkan: 'Dibatalkan',
    };
    const now = new Date().toISOString();
    let inserted = 0;
    let skipped = 0;
    const errors: Array<{ row: number; judul: string; message: string }> = [];

    parsed.data.rows.forEach((r, idx) => {
      const rowNum = idx + 2;
      const judul = r.judul.trim();
      const tempat = r.tempat.trim();
      const desaKey = r.desa.trim().replace(/^desa\s+/i, '').toLowerCase();
      const desaMatched = validDesaMap.get(desaKey);

      if (!judul) {
        errors.push({ row: rowNum, judul: '-', message: 'Kolom Judul kosong.' });
        skipped++;
        return;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(r.tanggal)) {
        errors.push({
          row: rowNum,
          judul,
          message: `Format tanggal "${r.tanggal}" tidak valid (gunakan YYYY-MM-DD).`,
        });
        skipped++;
        return;
      }
      if (!desaMatched) {
        errors.push({
          row: rowNum,
          judul,
          message: `Desa "${r.desa}" bukan bagian dari 12 desa wilayah kerja Puskesmas Kebonagung.`,
        });
        skipped++;
        return;
      }
      if (!tempat) {
        errors.push({ row: rowNum, judul, message: 'Kolom Tempat wajib diisi.' });
        skipped++;
        return;
      }

      const rawKat = r.kategori.toLowerCase();
      const kategori: CkgCategory = rawKat.includes('instansi')
        ? 'instansi'
        : rawKat.includes('pondok') || rawKat.includes('pesantren') || rawKat.includes('ponpes')
          ? 'pondok'
          : rawKat.includes('sekolah')
            ? 'sekolah'
            : 'masyarakat';
      const resolvedInstansi =
        kategori === 'instansi' ? (r.namaInstansi || tempat).trim() : null;
      const resolvedSekolah =
        kategori === 'sekolah' ? (r.namaSekolah || tempat).trim() : null;
      const resolvedPondok =
        kategori === 'pondok' ? (r.namaPondok || tempat).trim() : null;
      const status = validStatuses[r.status.toLowerCase()] || 'Terjadwal';

      if (kategori === 'instansi' && !resolvedInstansi) {
        errors.push({ row: rowNum, judul, message: 'Nama Instansi wajib diisi untuk CKG Instansi.' });
        skipped++;
        return;
      }
      if (kategori === 'sekolah' && !resolvedSekolah) {
        errors.push({ row: rowNum, judul, message: 'Nama Sekolah wajib diisi untuk CKG Sekolah.' });
        skipped++;
        return;
      }
      if (kategori === 'pondok' && !resolvedPondok) {
        errors.push({ row: rowNum, judul, message: 'Nama Pondok wajib diisi untuk CKG Pondok.' });
        skipped++;
        return;
      }

      db.agendas.push({
        id: `agd-${crypto.randomUUID().slice(0, 8)}`,
        judul,
        kategori,
        tanggal: r.tanggal,
        waktuMulai: r.waktuMulai || '08:00',
        waktuSelesai: r.waktuSelesai || '12:00',
        desa: desaMatched,
        tempat:
          kategori === 'instansi'
            ? resolvedInstansi || tempat
            : kategori === 'sekolah'
              ? resolvedSekolah || tempat
              : kategori === 'pondok'
                ? resolvedPondok || tempat
                : tempat,
        namaInstansi: resolvedInstansi,
        namaSekolah: resolvedSekolah,
        namaPondok: resolvedPondok,
        alamat: r.alamat || '',
        estimasiSasaran: r.estimasiSasaran || 0,
        petugasRencana: r.petugasRencana || '',
        status,
        keterangan: r.keterangan || '',
        linkedActivityId: null,
        createdByUserId: req.currentUser!.userId,
        createdAt: now,
        updatedAt: now,
      });
      inserted++;
    });

    saveDatabase(db);
    res.json({ inserted, skipped, errors });
  });

  app.post('/api/agendas/:id/complete', requireAuth, requireManager, (req: AuthedRequest, res) => {
    const idx = db.agendas.findIndex((ag) => ag.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Agenda tidak ditemukan.' });
      return;
    }
    const parsed = completeAgendaSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data realisasi tidak valid.' });
      return;
    }
    const ag = db.agendas[idx];
    const d = parsed.data;
    const now = new Date().toISOString();

    const act: StoredActivity = {
      id: `act-${crypto.randomUUID().slice(0, 8)}`,
      kategori: ag.kategori,
      tanggal: ag.tanggal,
      desa: ag.desa,
      tempatMasyarakatType:
        ag.kategori === 'masyarakat' ? (d.tempatMasyarakatType || 'ILP') : null,
      tempatMasyarakatCustom:
        ag.kategori === 'masyarakat' ? (d.tempatMasyarakatCustom || ag.tempat) : null,
      tempatInstansi: ag.kategori === 'instansi' ? (ag.namaInstansi || ag.tempat) : null,
      namaSekolah: ag.kategori === 'sekolah' ? (ag.namaSekolah || ag.tempat) : null,
      alamatSekolah: ag.kategori === 'sekolah' ? (ag.alamat || `Desa ${ag.desa}, Kec. Kebonagung`) : null,
      jenjangSekolah: ag.kategori === 'sekolah' ? 'SD/MI' : null,
      namaPondok: ag.kategori === 'pondok' ? (ag.namaPondok || ag.tempat) : null,
      alamatPondok: ag.kategori === 'pondok' ? (ag.alamat || `Desa ${ag.desa}, Kec. Kebonagung`) : null,
      sasaran: d.sasaran,
      pesertaHadir: d.pesertaHadir,
      petugasCkg: d.petugasCkg,
      catatan: d.catatan || ag.keterangan || '',
      createdByUserId: req.currentUser!.userId,
      createdByName: req.currentUser!.nama,
      createdAt: now,
      updatedAt: now,
    };

    db.activities.unshift(act);
    db.agendas[idx] = {
      ...ag,
      status: 'Selesai',
      linkedActivityId: act.id,
      updatedAt: now,
    };
    saveDatabase(db);
    res.json({ agenda: db.agendas[idx], activity: act });
  });

  // ---- VILLAGE TARGETS ----
  app.get('/api/targets', requireAuth, (_req, res) => {
    const sorted = [...db.villageTargets].sort((a, b) => a.desa.localeCompare(b.desa));
    res.json({ targets: sorted });
  });

  app.put('/api/targets/:desa', requireAuth, requireAdmin, (req, res) => {
    const desaParam = String(req.params.desa);
    if (!(DESA_LIST as readonly string[]).includes(desaParam)) {
      res.status(400).json({ error: 'Nama desa tidak valid.' });
      return;
    }
    const parsed = targetSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Target tidak valid.' });
      return;
    }
    const d = parsed.data;
    const tahun = d.tahun || new Date().getFullYear();
    const idx = db.villageTargets.findIndex((t) => t.desa === desaParam);
    const updated: StoredTarget = {
      desa: desaParam,
      tahun,
      targetMasyarakat: d.targetMasyarakat,
      targetInstansi: d.targetInstansi,
      targetSekolah: d.targetSekolah,
      targetPondok: d.targetPondok,
    };
    if (idx === -1) {
      db.villageTargets.push(updated);
    } else {
      db.villageTargets[idx] = updated;
    }
    saveDatabase(db);
    res.json({ target: updated });
  });

  // ---- EMPLOYEES (ADMIN ONLY) ----
  app.get('/api/employees', requireAuth, requireAdmin, (_req, res) => {
    const roleRank: Record<UserRole, number> = { admin: 0, pj_ckg: 1, karyawan: 2 };
    const list = db.users
      .map(toPublicUser)
      .sort((a, b) => (a.role !== b.role ? roleRank[a.role] - roleRank[b.role] : a.nama.localeCompare(b.nama)));
    res.json({ employees: list });
  });

  app.post('/api/employees', requireAuth, requireAdmin, (req, res) => {
    const parsed = employeeCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data karyawan tidak valid.' });
      return;
    }
    const d = parsed.data;
    const normId = normalizeUserId(d.userId);
    if (db.users.some((u) => normalizeUserId(u.userId) === normId)) {
      res.status(409).json({ error: `User ID "${d.userId}" sudah terdaftar.` });
      return;
    }
    const hashed = hashPassword(d.password);
    const now = new Date().toISOString();
    const newUser: StoredUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      nama: d.nama,
      userId: normId,
      passwordHash: hashed.hash,
      passwordSalt: hashed.salt,
      role: d.role,
      jabatan: d.jabatan || '',
      unit: d.unit || '',
      status: d.status,
      createdAt: now,
      updatedAt: now,
    };
    db.users.push(newUser);
    saveDatabase(db);
    res.status(201).json({ employee: toPublicUser(newUser) });
  });

  app.put('/api/employees/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const idx = db.users.findIndex((u) => u.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Data karyawan tidak ditemukan.' });
      return;
    }
    const parsed = employeeUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data karyawan tidak valid.' });
      return;
    }
    const d = parsed.data;
    const prev = db.users[idx];
    const normId = normalizeUserId(d.userId);

    const conflict = db.users.find((u, i) => i !== idx && normalizeUserId(u.userId) === normId);
    if (conflict) {
      res.status(409).json({ error: `User ID "${d.userId}" sudah digunakan karyawan lain.` });
      return;
    }

    if (prev.id === req.currentUser!.id && d.status !== 'Aktif') {
      res.status(400).json({ error: 'Tidak dapat menonaktifkan akun yang sedang digunakan.' });
      return;
    }

    let passwordHash = prev.passwordHash;
    let passwordSalt = prev.passwordSalt;
    if (d.password && d.password.trim().length > 0) {
      if (d.password.trim().length < 4) {
        res.status(400).json({ error: 'Password baru minimal 4 karakter.' });
        return;
      }
      const hashed = hashPassword(d.password.trim());
      passwordHash = hashed.hash;
      passwordSalt = hashed.salt;
    }

    const updated: StoredUser = {
      ...prev,
      nama: d.nama,
      userId: normId,
      passwordHash,
      passwordSalt,
      role: d.role,
      jabatan: d.jabatan || '',
      unit: d.unit || '',
      status: d.status,
      updatedAt: new Date().toISOString(),
    };

    // Keep sessions aligned if userId changed
    if (prev.userId !== normId) {
      db.sessions = db.sessions.map((s) =>
        s.userId === prev.userId ? { ...s, userId: normId } : s,
      );
    }
    if (d.status !== 'Aktif') {
      db.sessions = db.sessions.filter((s) => s.userId !== normId);
    }

    db.users[idx] = updated;
    saveDatabase(db);
    res.json({ employee: toPublicUser(updated) });
  });

  app.delete('/api/employees/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Data karyawan tidak ditemukan.' });
      return;
    }
    if (target.id === req.currentUser!.id) {
      res.status(400).json({ error: 'Tidak dapat menghapus akun yang sedang login.' });
      return;
    }
    const activeAdmins = db.users.filter((u) => u.role === 'admin' && u.status === 'Aktif');
    if (target.role === 'admin' && activeAdmins.length <= 1) {
      res.status(400).json({ error: 'Minimal harus tersisa satu akun Admin aktif.' });
      return;
    }
    db.users = db.users.filter((u) => u.id !== target.id);
    db.sessions = db.sessions.filter((s) => s.userId !== target.userId);
    saveDatabase(db);
    res.json({ ok: true });
  });

  app.post('/api/employees/bulk-import', requireAuth, requireAdmin, (req, res) => {
    const parsed = bulkEmployeeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Format data impor massal tidak valid.' });
      return;
    }

    const { rows, updateExisting } = parsed.data;
    const now = new Date().toISOString();
    let inserted = 0;
    let updated = 0;
    let skipped = 0;
    const errors: Array<{ row: number; userId: string; message: string }> = [];

    rows.forEach((row, index) => {
      const rowNum = index + 2; // 1-indexed spreadsheet header offset
      const nama = row.nama.trim();
      const normId = normalizeUserId(row.userId);
      const rawPassword = (row.password || '').trim();

      if (!nama) {
        errors.push({ row: rowNum, userId: row.userId || '-', message: 'Kolom Nama kosong.' });
        skipped++;
        return;
      }
      if (!normId || normId.length < 3) {
        errors.push({
          row: rowNum,
          userId: row.userId || '-',
          message: 'Kolom User ID wajib diisi (min. 3 karakter).',
        });
        skipped++;
        return;
      }

      const existingIdx = db.users.findIndex((u) => normalizeUserId(u.userId) === normId);
      if (existingIdx !== -1) {
        if (!updateExisting) {
          skipped++;
          return;
        }
        const prev = db.users[existingIdx];
        let passwordHash = prev.passwordHash;
        let passwordSalt = prev.passwordSalt;
        if (rawPassword) {
          if (rawPassword.length < 4) {
            errors.push({
              row: rowNum,
              userId: normId,
              message: 'Password minimal 4 karakter.',
            });
            skipped++;
            return;
          }
          const h = hashPassword(rawPassword);
          passwordHash = h.hash;
          passwordSalt = h.salt;
        }
        db.users[existingIdx] = {
          ...prev,
          nama,
          jabatan: row.jabatan || prev.jabatan,
          unit: row.unit || prev.unit,
          role: row.role || prev.role,
          status: row.status || prev.status,
          passwordHash,
          passwordSalt,
          updatedAt: now,
        };
        updated++;
      } else {
        if (!rawPassword || rawPassword.length < 4) {
          errors.push({
            row: rowNum,
            userId: normId,
            message: 'Karyawan baru wajib mengisi Password (min. 4 karakter).',
          });
          skipped++;
          return;
        }
        const h = hashPassword(rawPassword);
        db.users.push({
          id: `usr-${crypto.randomUUID().slice(0, 8)}`,
          nama,
          userId: normId,
          passwordHash: h.hash,
          passwordSalt: h.salt,
          role: row.role || 'karyawan',
          jabatan: row.jabatan || '',
          unit: row.unit || '',
          status: row.status || 'Aktif',
          createdAt: now,
          updatedAt: now,
        });
        inserted++;
      }
    });

    saveDatabase(db);
    res.json({ inserted, updated, skipped, errors });
  });

  // Return JSON 404 for unknown API paths
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  // Static / Vite middleware
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SIM-CKG Puskesmas Kebonagung server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
