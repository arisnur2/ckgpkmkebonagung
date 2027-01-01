export const DESA_LIST = [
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

export const DESA_SET = new Set<string>(DESA_LIST);
export const DESA_MAP = new Map<string, string>(
  DESA_LIST.map((d) => [d.toLowerCase(), d]),
);

export const MASYARAKAT_PLACE_LIST = [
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

export const MASYARAKAT_PLACE_SET = new Set<string>(MASYARAKAT_PLACE_LIST);

export type ConvexUserRole = 'admin' | 'pj_ckg' | 'karyawan';
export type ConvexCategory = 'masyarakat' | 'instansi' | 'sekolah' | 'pondok';
export type ConvexAgendaStatus = 'Terjadwal' | 'Berlangsung' | 'Selesai' | 'Dibatalkan';

export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days

export function normalizeUserId(value: string): string {
  return value.trim().toLowerCase();
}

export function normalizeRole(raw: unknown): ConvexUserRole {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'admin') return 'admin';
  if (s === 'pj_ckg' || s === 'pjckg' || s === 'pj ckg' || s === 'pj') return 'pj_ckg';
  return 'karyawan';
}

export function toPublicUser(u: {
  _id: string;
  nama: string;
  userId: string;
  role: ConvexUserRole;
  jabatan: string;
  unit: string;
  status: 'Aktif' | 'Nonaktif';
  createdAt: string;
  updatedAt: string;
}) {
  return {
    id: String(u._id),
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

export function mapActivityDoc(doc: Record<string, any>) {
  return {
    id: String(doc._id),
    kategori: doc.kategori as ConvexCategory,
    tanggal: String(doc.tanggal),
    desa: String(doc.desa),
    tempatMasyarakatType: doc.tempatMasyarakatType ?? null,
    tempatMasyarakatCustom: doc.tempatMasyarakatCustom ?? null,
    tempatInstansi: doc.tempatInstansi ?? null,
    namaSekolah: doc.namaSekolah ?? null,
    alamatSekolah: doc.alamatSekolah ?? null,
    jenjangSekolah: doc.jenjangSekolah ?? null,
    namaPondok: doc.namaPondok ?? null,
    alamatPondok: doc.alamatPondok ?? null,
    sasaran: Number(doc.sasaran || 0),
    pesertaHadir: Number(doc.pesertaHadir || 0),
    petugasCkg: String(doc.petugasCkg || ''),
    catatan: String(doc.catatan || ''),
    createdByUserId: String(doc.createdByUserId || ''),
    createdByName: String(doc.createdByName || ''),
    createdAt: String(doc.createdAt),
    updatedAt: String(doc.updatedAt),
  };
}

export function mapAgendaDoc(doc: Record<string, any>) {
  return {
    id: String(doc._id),
    judul: String(doc.judul),
    kategori: doc.kategori as ConvexCategory,
    tanggal: String(doc.tanggal),
    waktuMulai: String(doc.waktuMulai || '08:00'),
    waktuSelesai: String(doc.waktuSelesai || '12:00'),
    desa: String(doc.desa),
    tempat: String(doc.tempat || ''),
    namaInstansi: doc.namaInstansi ?? null,
    namaSekolah: doc.namaSekolah ?? null,
    namaPondok: doc.namaPondok ?? null,
    alamat: String(doc.alamat || ''),
    estimasiSasaran: Number(doc.estimasiSasaran || 0),
    petugasRencana: String(doc.petugasRencana || ''),
    status: String(doc.status || 'Terjadwal') as ConvexAgendaStatus,
    keterangan: String(doc.keterangan || ''),
    linkedActivityId: doc.linkedActivityId ?? null,
    createdByUserId: String(doc.createdByUserId || ''),
    createdAt: String(doc.createdAt),
    updatedAt: String(doc.updatedAt),
  };
}
