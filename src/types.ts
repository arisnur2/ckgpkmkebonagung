export type UserRole = 'admin' | 'pj_ckg' | 'karyawan';

export type CkgCategory = 'masyarakat' | 'instansi' | 'sekolah' | 'pondok';

export type MasyarakatPlaceType =
  | 'ILP'
  | 'Posyandu Balita'
  | 'Posyandu Lansia'
  | 'Posyandu Remaja'
  | 'Pertemuan'
  | 'Pos UKK'
  | 'Balai Desa'
  | 'Dusun'
  | 'RT/RW'
  | 'Pustu'
  | 'Polindes'
  | 'Lainnya';

export type AgendaStatus = 'Terjadwal' | 'Berlangsung' | 'Selesai' | 'Dibatalkan';

export interface PublicUser {
  id: string;
  nama: string;
  userId: string;
  role: UserRole;
  jabatan: string;
  unit: string;
  status: 'Aktif' | 'Nonaktif';
  createdAt: string;
  updatedAt: string;
}

export interface CkgActivity {
  id: string;
  kategori: CkgCategory;
  tanggal: string;
  desa: string;
  // CKG Masyarakat
  tempatMasyarakatType?: MasyarakatPlaceType | null;
  tempatMasyarakatCustom?: string | null;
  // CKG Instansi
  tempatInstansi?: string | null;
  // CKG Sekolah
  namaSekolah?: string | null;
  alamatSekolah?: string | null;
  jenjangSekolah?: string | null;
  // CKG Pondok
  namaPondok?: string | null;
  alamatPondok?: string | null;
  // Common metrics
  sasaran: number;
  pesertaHadir: number;
  petugasCkg: string;
  catatan: string;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface CkgAgenda {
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

export interface VillageTarget {
  desa: string;
  tahun: number;
  targetMasyarakat: number;
  targetInstansi: number;
  targetSekolah: number;
  targetPondok: number;
}

export interface BulkEmployeeRow {
  nama: string;
  userId: string;
  password?: string;
  jabatan?: string;
  unit?: string;
  role?: UserRole;
  status?: 'Aktif' | 'Nonaktif';
}

export interface BulkAgendaRow {
  judul: string;
  kategori: CkgCategory;
  tanggal: string;
  waktuMulai?: string;
  waktuSelesai?: string;
  desa: string;
  tempat: string;
  namaInstansi?: string;
  namaSekolah?: string;
  namaPondok?: string;
  alamat?: string;
  estimasiSasaran?: number;
  petugasRencana?: string;
  status?: AgendaStatus;
  keterangan?: string;
}

export interface BulkImportResult {
  inserted: number;
  updated: number;
  skipped: number;
  errors: Array<{ row: number; userId: string; message: string }>;
}

export interface BulkAgendaImportResult {
  inserted: number;
  skipped: number;
  errors: Array<{ row: number; judul: string; message: string }>;
}

export interface PublicCategorySummary {
  key: CkgCategory;
  label: string;
  target: number;
  hadir: number;
  kegiatan: number;
  pct: number;
}

export interface PublicSummary {
  tahun: number;
  totalTarget: number;
  totalHadir: number;
  pct: number;
  totalKegiatan: number;
  desaAktif: number;
  totalDesa: number;
  categories: PublicCategorySummary[];
}

export type AppTab =
  | 'ringkasan'
  | 'kegiatan'
  | 'agenda'
  | 'pemetaan'
  | 'laporan'
  | 'karyawan'
  | 'deploy';
