import type { MasyarakatPlaceType, UserRole } from '../types.ts';

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  pj_ckg: 'PJ CKG',
  karyawan: 'Karyawan',
};

export function canManageScheduleAndEntries(role: UserRole | undefined): boolean {
  return role === 'admin' || role === 'pj_ckg';
}

export function canDownloadExports(role: UserRole | undefined): boolean {
  return role === 'admin' || role === 'pj_ckg';
}

export const KECAMATAN_NAME = 'Kebonagung';
export const KABUPATEN_NAME = 'Pacitan';
export const PUSKESMAS_NAME = 'UPT Puskesmas Kebonagung';
export const PUSKESMAS_ADDRESS = 'Jl. Raya Kebonagung No. 1, Kec. Kebonagung, Kab. Pacitan, Jawa Timur 63561';

/**
 * 12 Desa wilayah kerja resmi UPT Puskesmas Kebonagung, Kabupaten Pacitan
 * (berdasarkan pembagian wilayah kerja Puskesmas Kebonagung vs Puskesmas Ketrowonojoyo).
 */
export const DESA_LIST: readonly string[] = [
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

export const MASYARAKAT_PLACE_OPTIONS: readonly MasyarakatPlaceType[] = [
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

export const JENJANG_SEKOLAH_OPTIONS: readonly string[] = [
  'PAUD/TK',
  'SD/MI',
  'SMP/MTs',
  'SMA/SMK/MA',
  'Pesantren/Lainnya',
] as const;

export const CATEGORY_LABELS: Record<'masyarakat' | 'instansi' | 'sekolah' | 'pondok', string> = {
  masyarakat: 'CKG Masyarakat',
  instansi: 'CKG Instansi',
  sekolah: 'CKG Sekolah',
  pondok: 'CKG Pondok',
};

export interface DesaMapTile {
  desa: string;
  code: string;
  col: number;
  row: number;
  zona: 'Barat' | 'Tengah' | 'Timur' | 'Selatan';
  dusunCount: number;
}

/**
 * Peta grid tematik 12 desa wilayah kerja UPT Puskesmas Kebonagung (4 kolom × 3 baris),
 * disusun berdekatan mengikuti orientasi barat–timur dan utara–selatan.
 */
export const DESA_MAP_TILES: readonly DesaMapTile[] = [
  // Row 0 — Utara & Barat-Timur Atas
  { desa: 'Banjarjo', code: 'BNJ', col: 0, row: 0, zona: 'Barat', dusunCount: 4 },
  { desa: 'Kebonagung', code: 'KBA', col: 1, row: 0, zona: 'Tengah', dusunCount: 6 },
  { desa: 'Karanganyar', code: 'KRA', col: 2, row: 0, zona: 'Timur', dusunCount: 4 },
  { desa: 'Klesem', code: 'KLS', col: 3, row: 0, zona: 'Timur', dusunCount: 5 },

  // Row 1 — Lembah Tengah
  { desa: 'Purwoasri', code: 'PWS', col: 0, row: 1, zona: 'Barat', dusunCount: 5 },
  { desa: 'Sidomulyo', code: 'SDM', col: 1, row: 1, zona: 'Tengah', dusunCount: 4 },
  { desa: 'Gawang', code: 'GWG', col: 2, row: 1, zona: 'Timur', dusunCount: 5 },
  { desa: 'Mantren', code: 'MTR', col: 3, row: 1, zona: 'Timur', dusunCount: 4 },

  // Row 2 — Selatan
  { desa: 'Katipugal', code: 'KPG', col: 0, row: 2, zona: 'Selatan', dusunCount: 5 },
  { desa: 'Kalipelus', code: 'KLP', col: 1, row: 2, zona: 'Selatan', dusunCount: 5 },
  { desa: 'Plumbungan', code: 'PLB', col: 2, row: 2, zona: 'Selatan', dusunCount: 4 },
  { desa: 'Karangnongko', code: 'KRN', col: 3, row: 2, zona: 'Selatan', dusunCount: 4 },
] as const;

export function formatActivityLocation(activity: {
  kategori: 'masyarakat' | 'instansi' | 'sekolah' | 'pondok';
  tempatMasyarakatType?: string | null;
  tempatMasyarakatCustom?: string | null;
  tempatInstansi?: string | null;
  namaSekolah?: string | null;
  alamatSekolah?: string | null;
  jenjangSekolah?: string | null;
  namaPondok?: string | null;
  alamatPondok?: string | null;
}): string {
  if (activity.kategori === 'masyarakat') {
    if (activity.tempatMasyarakatType === 'Lainnya' && activity.tempatMasyarakatCustom) {
      return activity.tempatMasyarakatCustom;
    }
    if (activity.tempatMasyarakatCustom) {
      return `${activity.tempatMasyarakatType || 'Lokasi'} — ${activity.tempatMasyarakatCustom}`;
    }
    return activity.tempatMasyarakatType || 'ILP';
  }
  if (activity.kategori === 'instansi') {
    return activity.tempatInstansi || '-';
  }
  if (activity.kategori === 'pondok') {
    return activity.namaPondok || '-';
  }
  return activity.namaSekolah
    ? activity.jenjangSekolah
      ? `${activity.namaSekolah} (${activity.jenjangSekolah})`
      : activity.namaSekolah
    : '-';
}

export function formatDateId(dateStr: string): string {
  if (!dateStr) return '-';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];
  if (!year || month < 1 || month > 12 || !day) return dateStr;
  return `${day} ${months[month - 1]} ${year}`;
}

export function formatMonthId(monthKey: string): string {
  const parts = monthKey.split('-');
  if (parts.length !== 2) return monthKey;
  const months = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  const m = Number(parts[1]);
  if (m < 1 || m > 12) return monthKey;
  return `${months[m - 1]} ${parts[0]}`;
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('id-ID').format(n || 0);
}

export function getCapaianLevel(pct: number, hasTarget: boolean): {
  label: string;
  textColor: string;
  bgTint: string;
  fillHex: string;
  strokeHex: string;
  barHex: string;
} {
  if (!hasTarget) {
    return {
      label: 'Belum Diatur',
      textColor: 'text-slate-600',
      bgTint: 'bg-slate-100',
      fillHex: '#EEF2F0',
      strokeHex: '#CBD5D0',
      barHex: '#94A3B8',
    };
  }
  if (pct >= 80) {
    return {
      label: 'Tercapai',
      textColor: 'text-emerald-800',
      bgTint: 'bg-emerald-50',
      fillHex: '#0F766E',
      strokeHex: '#115E59',
      barHex: '#0F766E',
    };
  }
  if (pct >= 50) {
    return {
      label: 'Berjalan',
      textColor: 'text-amber-800',
      bgTint: 'bg-amber-50',
      fillHex: '#D97706',
      strokeHex: '#B45309',
      barHex: '#D97706',
    };
  }
  if (pct > 0) {
    return {
      label: 'Perlu Ditingkatkan',
      textColor: 'text-rose-800',
      bgTint: 'bg-rose-50',
      fillHex: '#BE123C',
      strokeHex: '#9F1239',
      barHex: '#BE123C',
    };
  }
  return {
    label: 'Belum Ada',
    textColor: 'text-slate-600',
    bgTint: 'bg-slate-100',
    fillHex: '#E8EEEC',
    strokeHex: '#C4D0CB',
    barHex: '#CBD5D0',
  };
}
