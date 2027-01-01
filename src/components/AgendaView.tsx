import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Plus,
  Calendar,
  List,
  Pencil,
  Trash2,
  CheckCircle2,
  X,
  ChevronLeft,
  ChevronRight,
  Upload,
  Download,
  FileSpreadsheet,
} from 'lucide-react';
import { api } from '../api/client.ts';
import type {
  AgendaStatus,
  BulkAgendaImportResult,
  BulkAgendaRow,
  CkgAgenda,
  CkgCategory,
  MasyarakatPlaceType,
  PublicUser,
} from '../types.ts';
import {
  CATEGORY_LABELS,
  DESA_LIST,
  MASYARAKAT_PLACE_OPTIONS,
  canManageScheduleAndEntries,
  formatDateId,
  formatMonthId,
  formatNumber,
} from '../data/kebonagung.ts';

interface AgendaViewProps {
  agendas: CkgAgenda[];
  currentUser: PublicUser;
  onChanged: () => Promise<void>;
}

const STATUS_OPTIONS: readonly AgendaStatus[] = [
  'Terjadwal',
  'Berlangsung',
  'Selesai',
  'Dibatalkan',
] as const;

const STATUS_TEXT_COLOR: Record<AgendaStatus, string> = {
  Terjadwal: 'text-[#0F6B5B]',
  Berlangsung: 'text-amber-800',
  Selesai: 'text-emerald-800',
  Dibatalkan: 'text-[#7A8C85]',
};

function getTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Convert Excel serial date number or common dd/mm/yyyy string into YYYY-MM-DD
 */
function parseSpreadsheetDate(raw: unknown): string {
  if (typeof raw === 'number' && raw > 25000 && raw < 80000) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const s = String(raw ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return s;
}

export function AgendaView({ agendas, currentUser, onChanged }: AgendaViewProps) {
  const canManage = canManageScheduleAndEntries(currentUser.role);
  const [viewingAgenda, setViewingAgenda] = useState<CkgAgenda | null>(null);
  const [viewMode, setViewMode] = useState<'daftar' | 'kalender'>('daftar');
  const [filterKategori, setFilterKategori] = useState<'semua' | CkgCategory>('semua');
  const [filterStatus, setFilterStatus] = useState<'semua' | AgendaStatus>('semua');

  const today = new Date();
  const [calYear, setCalYear] = useState(today.getFullYear());
  const [calMonth, setCalMonth] = useState(today.getMonth());

  // Create / edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CkgAgenda | null>(null);
  const [judul, setJudul] = useState('');
  const [kategori, setKategori] = useState<CkgCategory>('masyarakat');
  const [tanggal, setTanggal] = useState(getTodayStr());
  const [waktuMulai, setWaktuMulai] = useState('08:00');
  const [waktuSelesai, setWaktuSelesai] = useState('12:00');
  const [desa, setDesa] = useState<string>('Kebonagung');
  const [tempat, setTempat] = useState('');
  const [namaInstansi, setNamaInstansi] = useState('');
  const [namaSekolah, setNamaSekolah] = useState('');
  const [namaPondok, setNamaPondok] = useState('');
  const [alamat, setAlamat] = useState('');
  const [estimasiSasaran, setEstimasiSasaran] = useState('');
  const [petugasRencana, setPetugasRencana] = useState('');
  const [status, setStatus] = useState<AgendaStatus>('Terjadwal');
  const [keterangan, setKeterangan] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Convert agenda to completed activity
  const [completingAgenda, setCompletingAgenda] = useState<CkgAgenda | null>(null);
  const [compPlaceType, setCompPlaceType] = useState<MasyarakatPlaceType>('ILP');
  const [compSasaran, setCompSasaran] = useState('');
  const [compHadir, setCompHadir] = useState('');
  const [compPetugas, setCompPetugas] = useState('');
  const [compCatatan, setCompCatatan] = useState('');
  const [completing, setCompleting] = useState(false);
  const [compError, setCompError] = useState<string | null>(null);

  // Bulk Upload Jadwal CKG
  const [importOpen, setImportOpen] = useState(false);
  const [parsedRows, setParsedRows] = useState<BulkAgendaRow[]>([]);
  const [fileName, setFileName] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<BulkAgendaImportResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    return agendas
      .filter((ag) => {
        if (filterKategori !== 'semua' && ag.kategori !== filterKategori) return false;
        if (filterStatus !== 'semua' && ag.status !== filterStatus) return false;
        return true;
      })
      .sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  }, [agendas, filterKategori, filterStatus]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(calYear, calMonth, 1).getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; dateStr: string | null; items: CkgAgenda[] }> = [];

    for (let i = 0; i < firstDay; i++) {
      cells.push({ day: null, dateStr: null, items: [] });
    }
    const prefix = `${calYear}-${String(calMonth + 1).padStart(2, '0')}`;
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${prefix}-${String(d).padStart(2, '0')}`;
      cells.push({
        day: d,
        dateStr,
        items: filtered.filter((ag) => ag.tanggal === dateStr),
      });
    }
    return cells;
  }, [calYear, calMonth, filtered]);

  // Download template jadwal CKG
  const downloadTemplate = (format: 'xlsx' | 'csv') => {
    const sample = [
      {
        Judul: 'CKG ILP Desa Purwoasri',
        Kategori: 'masyarakat',
        Tanggal: getTodayStr(),
        'Waktu Mulai': '08:00',
        'Waktu Selesai': '12:00',
        Desa: 'Purwoasri',
        Tempat: 'ILP Balai Desa Purwoasri',
        'Nama Instansi': '',
        'Nama Sekolah': '',
        'Nama Pondok': '',
        Alamat: 'Dusun Krajan, Purwoasri',
        'Estimasi Sasaran': 120,
        'Petugas Rencana': 'dr. Hendra Prasetyo, Siti Rahmawati',
        Status: 'Terjadwal',
        Keterangan: 'Siapkan alat cek GDS dan kolesterol',
      },
      {
        Judul: 'CKG Instansi Kantor Kecamatan Kebonagung',
        Kategori: 'instansi',
        Tanggal: getTodayStr(),
        'Waktu Mulai': '09:00',
        'Waktu Selesai': '12:00',
        Desa: 'Kebonagung',
        Tempat: 'Kantor Kecamatan Kebonagung',
        'Nama Instansi': 'Kantor Kecamatan Kebonagung',
        'Nama Sekolah': '',
        'Nama Pondok': '',
        Alamat: 'Jl. Raya Kebonagung No. 2',
        'Estimasi Sasaran': 45,
        'Petugas Rencana': 'dr. Hendra Prasetyo, Budi Santoso',
        Status: 'Terjadwal',
        Keterangan: 'Pemeriksaan ASN dan staf kecamatan',
      },
      {
        Judul: 'CKG Sekolah SDN 1 Kebonagung',
        Kategori: 'sekolah',
        Tanggal: getTodayStr(),
        'Waktu Mulai': '08:30',
        'Waktu Selesai': '11:30',
        Desa: 'Kebonagung',
        Tempat: 'SDN 1 Kebonagung',
        'Nama Instansi': '',
        'Nama Sekolah': 'SDN 1 Kebonagung',
        'Nama Pondok': '',
        Alamat: 'Jl. Raya Kebonagung RT 02 RW 01',
        'Estimasi Sasaran': 110,
        'Petugas Rencana': 'Dewi Lestari, A.Md.Gz, Siti Rahmawati',
        Status: 'Terjadwal',
        Keterangan: 'Koordinasi dengan guru UKS',
      },
      {
        Judul: 'CKG Pondok Pesantren Nurul Huda',
        Kategori: 'pondok',
        Tanggal: getTodayStr(),
        'Waktu Mulai': '08:30',
        'Waktu Selesai': '12:00',
        Desa: 'Purwoasri',
        Tempat: 'Pondok Pesantren Nurul Huda',
        'Nama Instansi': '',
        'Nama Sekolah': '',
        'Nama Pondok': 'Pondok Pesantren Nurul Huda',
        Alamat: 'Dusun Tengah, Desa Purwoasri',
        'Estimasi Sasaran': 75,
        'Petugas Rencana': 'dr. Hendra Prasetyo, Dewi Lestari, A.Md.Gz',
        Status: 'Terjadwal',
        Keterangan: 'Koordinasi dengan pengurus pondok',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    ws['!cols'] = [
      { wch: 30 },
      { wch: 13 },
      { wch: 13 },
      { wch: 12 },
      { wch: 13 },
      { wch: 15 },
      { wch: 24 },
      { wch: 26 },
      { wch: 24 },
      { wch: 26 },
      { wch: 26 },
      { wch: 15 },
      { wch: 28 },
      { wch: 13 },
      { wch: 28 },
    ];
    if (format === 'xlsx') {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Template Jadwal CKG');
      XLSX.writeFile(wb, 'Template_Jadwal_CKG_Kebonagung.xlsx');
    } else {
      const csv = XLSX.utils.sheet_to_csv(ws);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Template_Jadwal_CKG_Kebonagung.csv';
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  // Download current schedule list (.xlsx)
  const downloadSchedules = () => {
    const rows = filtered.map((ag, i) => ({
      No: i + 1,
      Judul: ag.judul,
      Kategori: ag.kategori,
      Tanggal: ag.tanggal,
      'Waktu Mulai': ag.waktuMulai,
      'Waktu Selesai': ag.waktuSelesai,
      Desa: ag.desa,
      Tempat: ag.tempat,
      'Nama Instansi': ag.kategori === 'instansi' ? (ag.namaInstansi || ag.tempat) : '',
      'Nama Sekolah': ag.kategori === 'sekolah' ? (ag.namaSekolah || ag.tempat) : '',
      'Nama Pondok': ag.kategori === 'pondok' ? (ag.namaPondok || ag.tempat) : '',
      Alamat: ag.alamat,
      'Estimasi Sasaran': ag.estimasiSasaran,
      'Petugas Rencana': ag.petugasRencana,
      Status: ag.status,
      Keterangan: ag.keterangan,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 5 },
      { wch: 30 },
      { wch: 12 },
      { wch: 12 },
      { wch: 11 },
      { wch: 12 },
      { wch: 15 },
      { wch: 24 },
      { wch: 26 },
      { wch: 26 },
      { wch: 26 },
      { wch: 26 },
      { wch: 15 },
      { wch: 28 },
      { wch: 12 },
      { wch: 28 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Jadwal CKG');
    XLSX.writeFile(wb, `Jadwal_CKG_Kebonagung_${getTodayStr()}.xlsx`);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    setImportResult(null);
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const sheetName = wb.SheetNames[0];
      if (!sheetName) {
        setImportError('File jadwal kosong.');
        return;
      }
      const ws = wb.Sheets[sheetName];
      const rawObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
      if (rawObjects.length === 0) {
        setImportError('Tidak ada baris data jadwal di bawah header.');
        return;
      }

      const mapped: BulkAgendaRow[] = rawObjects.map((obj) => {
        const entry: Record<string, unknown> = {};
        Object.entries(obj).forEach(([k, v]) => {
          entry[normalizeHeader(k)] = v;
        });

        const rawKat = String(entry.kategori || entry.jenis || 'masyarakat').toLowerCase();
        const kat: CkgCategory = rawKat.includes('instansi')
          ? 'instansi'
          : rawKat.includes('pondok') || rawKat.includes('pesantren') || rawKat.includes('ponpes')
            ? 'pondok'
            : rawKat.includes('sekolah')
              ? 'sekolah'
              : 'masyarakat';

        const rawStatus = String(entry.status || 'Terjadwal').trim();
        const statusNorm: AgendaStatus =
          rawStatus.toLowerCase() === 'selesai'
            ? 'Selesai'
            : rawStatus.toLowerCase() === 'berlangsung'
              ? 'Berlangsung'
              : rawStatus.toLowerCase() === 'dibatalkan'
                ? 'Dibatalkan'
                : 'Terjadwal';

        const instansiVal = String(entry.namainstansi || entry.instansi || entry.kantor || '').trim();
        const sekolahVal = String(entry.namasekolah || entry.sekolah || '').trim();
        const pondokVal = String(entry.namapondok || entry.pondok || entry.pesantren || entry.ponpes || '').trim();
        const tempatVal = String(entry.tempat || entry.lokasi || '').trim();

        return {
          judul: String(entry.judul || entry.kegiatan || entry.namajadwal || '').trim(),
          kategori: kat,
          tanggal: parseSpreadsheetDate(entry.tanggal || entry.tgl),
          waktuMulai: String(entry.waktumulai || entry.jammulai || entry.mulai || '08:00').trim() || '08:00',
          waktuSelesai: String(entry.waktuselesai || entry.jamselesai || entry.selesai || '12:00').trim() || '12:00',
          desa: String(entry.desa || entry.wilayah || '').trim(),
          tempat:
            kat === 'instansi'
              ? instansiVal || tempatVal
              : kat === 'sekolah'
                ? sekolahVal || tempatVal
                : kat === 'pondok'
                  ? pondokVal || tempatVal
                  : tempatVal,
          namaInstansi: kat === 'instansi' ? (instansiVal || tempatVal) : '',
          namaSekolah: kat === 'sekolah' ? (sekolahVal || tempatVal) : '',
          namaPondok: kat === 'pondok' ? (pondokVal || tempatVal) : '',
          alamat: String(entry.alamat || entry.alamatsekolah || entry.alamatpondok || '').trim(),
          estimasiSasaran: Math.max(0, Math.round(Number(entry.estimasisasaran || entry.sasaran || 0) || 0)),
          petugasRencana: String(entry.petugasrencana || entry.petugas || entry.namapetugas || '').trim(),
          status: statusNorm,
          keterangan: String(entry.keterangan || entry.catatan || '').trim(),
        };
      });

      setParsedRows(mapped);
    } catch {
      setImportError('Gagal membaca file. Gunakan format .xlsx, .xls, atau .csv yang valid.');
    }
  };

  const handleBulkImport = async () => {
    if (parsedRows.length === 0) return;
    setImporting(true);
    setImportError(null);
    try {
      const result = await api.bulkImportAgendas(parsedRows);
      setImportResult(result);
      await onChanged();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Gagal mengunggah jadwal CKG.');
    } finally {
      setImporting(false);
    }
  };

  const openCreate = (presetDate?: string) => {
    setEditing(null);
    setJudul('');
    setKategori('masyarakat');
    setTanggal(presetDate || getTodayStr());
    setWaktuMulai('08:00');
    setWaktuSelesai('12:00');
    setDesa('Kebonagung');
    setTempat('');
    setNamaInstansi('');
    setNamaSekolah('');
    setNamaPondok('');
    setAlamat('');
    setEstimasiSasaran('');
    setPetugasRencana('');
    setStatus('Terjadwal');
    setKeterangan('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (ag: CkgAgenda) => {
    setEditing(ag);
    setJudul(ag.judul);
    setKategori(ag.kategori);
    setTanggal(ag.tanggal);
    setWaktuMulai(ag.waktuMulai);
    setWaktuSelesai(ag.waktuSelesai);
    setDesa(ag.desa);
    setTempat(ag.tempat);
    setNamaInstansi(ag.kategori === 'instansi' ? (ag.namaInstansi || ag.tempat) : '');
    setNamaSekolah(ag.kategori === 'sekolah' ? (ag.namaSekolah || ag.tempat) : '');
    setNamaPondok(ag.kategori === 'pondok' ? (ag.namaPondok || ag.tempat) : '');
    setAlamat(ag.alamat);
    setEstimasiSasaran(String(ag.estimasiSasaran));
    setPetugasRencana(ag.petugasRencana);
    setStatus(ag.status);
    setKeterangan(ag.keterangan);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveAgenda = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!judul.trim()) {
      setFormError('Judul jadwal wajib diisi.');
      return;
    }
    if (kategori === 'instansi' && !namaInstansi.trim()) {
      setFormError('Nama Instansi wajib diisi untuk agenda CKG Instansi.');
      return;
    }
    if (kategori === 'sekolah' && !namaSekolah.trim()) {
      setFormError('Nama Sekolah wajib diisi untuk agenda CKG Sekolah.');
      return;
    }
    if (kategori === 'pondok' && !namaPondok.trim()) {
      setFormError('Nama Pondok wajib diisi untuk agenda CKG Pondok.');
      return;
    }
    if (kategori === 'masyarakat' && !tempat.trim()) {
      setFormError('Lokasi/tempat wajib diisi.');
      return;
    }
    const resolvedTempat =
      kategori === 'instansi'
        ? namaInstansi.trim()
        : kategori === 'sekolah'
          ? namaSekolah.trim()
          : kategori === 'pondok'
            ? namaPondok.trim()
            : tempat.trim();
    const payload = {
      judul: judul.trim(),
      kategori,
      tanggal,
      waktuMulai,
      waktuSelesai,
      desa,
      tempat: resolvedTempat,
      namaInstansi: kategori === 'instansi' ? namaInstansi.trim() : null,
      namaSekolah: kategori === 'sekolah' ? namaSekolah.trim() : null,
      namaPondok: kategori === 'pondok' ? namaPondok.trim() : null,
      alamat: alamat.trim(),
      estimasiSasaran: Math.max(0, Math.round(Number(estimasiSasaran) || 0)),
      petugasRencana: petugasRencana.trim(),
      status,
      keterangan: keterangan.trim(),
    };
    setSaving(true);
    try {
      if (editing) {
        await api.updateAgenda(editing.id, payload);
      } else {
        await api.createAgenda(payload);
      }
      await onChanged();
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan jadwal.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAgenda = async (ag: CkgAgenda) => {
    try {
      await api.deleteAgenda(ag.id);
      await onChanged();
    } catch {
      // ignore
    }
  };

  const openComplete = (ag: CkgAgenda) => {
    setCompletingAgenda(ag);
    setCompPlaceType('ILP');
    setCompSasaran(String(ag.estimasiSasaran || ''));
    setCompHadir('');
    setCompPetugas(ag.petugasRencana || '');
    setCompCatatan(ag.keterangan || '');
    setCompError(null);
  };

  const handleCompleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completingAgenda) return;
    setCompError(null);
    const sasaranNum = Number(compSasaran);
    const hadirNum = Number(compHadir);
    if (Number.isNaN(sasaranNum) || sasaranNum < 0 || Number.isNaN(hadirNum) || hadirNum < 0) {
      setCompError('Masukkan angka Sasaran dan Peserta Hadir yang valid.');
      return;
    }
    if (!compPetugas.trim()) {
      setCompError('Nama Petugas CKG wajib diisi.');
      return;
    }
    setCompleting(true);
    try {
      await api.completeAgenda(completingAgenda.id, {
        tempatMasyarakatType:
          completingAgenda.kategori === 'masyarakat' ? compPlaceType : null,
        tempatMasyarakatCustom:
          completingAgenda.kategori === 'masyarakat' ? completingAgenda.tempat : null,
        sasaran: Math.round(sasaranNum),
        pesertaHadir: Math.round(hadirNum),
        petugasCkg: compPetugas.trim(),
        catatan: compCatatan.trim(),
      });
      await onChanged();
      setCompletingAgenda(null);
    } catch (err) {
      setCompError(err instanceof Error ? err.message : 'Gagal mencatat realisasi.');
    } finally {
      setCompleting(false);
    }
  };

  const shiftMonth = (delta: number) => {
    const next = new Date(calYear, calMonth + delta, 1);
    setCalYear(next.getFullYear());
    setCalMonth(next.getMonth());
  };

  const monthKey = `${calYear}-${String(calMonth + 1).padStart(2, '0')}`;

  return (
    <div className="space-y-5">
      {/* Header with Download & Upload Jadwal actions */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#12211C] tracking-tight">
            Agenda & Jadwal CKG
          </h1>
          <p className="text-sm text-[#52675F] mt-1">
            {canManage
              ? `Kelola jadwal pelaksanaan di ${DESA_LIST.length} desa, unggah jadwal massal, atau unduh rekap jadwal.`
              : `Lihat jadwal pelaksanaan CKG di ${DESA_LIST.length} desa wilayah kerja UPT Puskesmas Kebonagung.`}
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => downloadTemplate('xlsx')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#CFD8D4] bg-white hover:bg-[#F5F7F6] text-xs font-medium text-[#12211C] whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Template Excel
            </button>
            <button
              type="button"
              onClick={downloadSchedules}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#CFD8D4] bg-white hover:bg-[#F5F7F6] text-xs font-medium text-[#12211C] whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
              Download Jadwal
            </button>
            <button
              type="button"
              onClick={() => {
                setParsedRows([]);
                setFileName('');
                setImportError(null);
                setImportResult(null);
                setImportOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#0F6B5B] bg-[#ECF5F2] hover:bg-[#D2E8E1] text-xs font-medium text-[#0B5447] whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Upload Jadwal
            </button>
            <button
              type="button"
              onClick={() => openCreate()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F6B5B] hover:bg-[#0B5447] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Tambah Jadwal
            </button>
          </div>
        )}
      </div>

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1 p-1 bg-[#E5ECE9] rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('daftar')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                viewMode === 'daftar'
                  ? 'bg-white text-[#12211C] shadow-xs'
                  : 'text-[#4C6159] hover:text-[#12211C]'
              }`}
            >
              <List className="w-3.5 h-3.5" aria-hidden="true" />
              Daftar Jadwal
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kalender')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                viewMode === 'kalender'
                  ? 'bg-white text-[#12211C] shadow-xs'
                  : 'text-[#4C6159] hover:text-[#12211C]'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
              Kalender
            </button>
          </div>

          <select
            aria-label="Filter kategori agenda"
            value={filterKategori}
            onChange={(e) => setFilterKategori(e.target.value as 'semua' | CkgCategory)}
            className="h-9 px-3 rounded-lg border border-[#CFD8D4] bg-white text-xs font-medium text-[#12211C]"
          >
            <option value="semua">Semua Kategori</option>
            <option value="masyarakat">CKG Masyarakat</option>
            <option value="instansi">CKG Instansi</option>
            <option value="sekolah">CKG Sekolah</option>
            <option value="pondok">CKG Pondok</option>
          </select>

          <select
            aria-label="Filter status agenda"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as 'semua' | AgendaStatus)}
            className="h-9 px-3 rounded-lg border border-[#CFD8D4] bg-white text-xs font-medium text-[#12211C]"
          >
            <option value="semua">Semua Status</option>
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <p className="text-xs text-[#52675F] tabular-nums">
          <strong className="text-[#12211C]">{filtered.length}</strong> jadwal ditemukan
        </p>
      </div>

      {/* View Content */}
      {viewMode === 'daftar' ? (
        <div className="bg-white border border-[#DFE6E2] rounded-xl overflow-hidden">
          {filtered.length === 0 ? (
            <div className="py-14 px-6 text-center">
              <p className="text-sm font-medium text-[#12211C]">Belum ada jadwal CKG</p>
              <p className="text-xs text-[#61756E] mt-1">
                {canManage
                  ? 'Tambahkan jadwal satu per satu atau unggah file Excel/CSV secara massal.'
                  : 'Belum ada jadwal pelaksanaan CKG yang terdaftar saat ini.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#EEF2F0]">
              {filtered.map((ag) => (
                <div
                  key={ag.id}
                  className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#F7FAF8] transition-colors"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <div className="w-16 shrink-0 rounded-xl bg-[#F0F5F3] border border-[#DCE6E2] py-2 px-1 text-center">
                      <p className="text-base font-mono tabular-nums font-bold text-[#0F6B5B] leading-none">
                        {formatDateId(ag.tanggal).split(' ')[0]}
                      </p>
                      <p className="text-[11px] font-medium text-[#4C6159] mt-1">
                        {formatDateId(ag.tanggal).split(' ')[1]}
                      </p>
                      <p className="text-[10px] font-mono tabular-nums text-[#6B7D76] mt-0.5">
                        {ag.waktuMulai}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className={`font-semibold ${STATUS_TEXT_COLOR[ag.status]}`}>
                          {ag.status}
                        </span>
                        <span className="text-[#9AB0A7]" aria-hidden="true">·</span>
                        <span className="text-[#4C6159]">{CATEGORY_LABELS[ag.kategori]}</span>
                        <span className="text-[#9AB0A7]" aria-hidden="true">·</span>
                        <span className="text-[#12211C] font-medium">Desa {ag.desa}</span>
                      </div>
                      <h3 className="text-sm font-semibold text-[#12211C] mt-1">{ag.judul}</h3>
                      <p className="text-xs text-[#52675F] mt-1">
                        {ag.kategori === 'instansi' ? (
                          <>
                            <span className="font-semibold text-[#12211C]">
                              Instansi: {ag.namaInstansi || ag.tempat}
                            </span>
                            {ag.alamat ? ` — ${ag.alamat}` : ''}
                          </>
                        ) : ag.kategori === 'sekolah' ? (
                          <>
                            <span className="font-semibold text-[#12211C]">
                              Sekolah: {ag.namaSekolah || ag.tempat}
                            </span>
                            {ag.alamat ? ` — ${ag.alamat}` : ''}
                          </>
                        ) : ag.kategori === 'pondok' ? (
                          <>
                            <span className="font-semibold text-[#12211C]">
                              Pondok: {ag.namaPondok || ag.tempat}
                            </span>
                            {ag.alamat ? ` — ${ag.alamat}` : ''}
                          </>
                        ) : (
                          <>
                            {ag.tempat}
                            {ag.alamat ? ` — ${ag.alamat}` : ''}
                          </>
                        )}
                      </p>
                      <p className="text-xs text-[#6B7D76] mt-1">
                        Estimasi sasaran:{' '}
                        <span className="font-mono tabular-nums font-semibold text-[#12211C]">
                          {formatNumber(ag.estimasiSasaran)}
                        </span>
                        {ag.petugasRencana ? (
                          <>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            Petugas: {ag.petugasRencana}
                          </>
                        ) : null}
                      </p>
                    </div>
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-2 shrink-0 pl-20 lg:pl-0">
                      {ag.status !== 'Selesai' && ag.status !== 'Dibatalkan' && (
                        <button
                          type="button"
                          onClick={() => openComplete(ag)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#ECF5F2] hover:bg-[#D2E8E1] text-[#0B5447] text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Catat Realisasi
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEdit(ag)}
                        aria-label="Edit jadwal"
                        className="p-2 rounded-lg text-[#52675F] hover:text-[#0F6B5B] hover:bg-[#ECF5F2] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAgenda(ag)}
                        aria-label="Hapus jadwal"
                        className="p-2 rounded-lg text-[#52675F] hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white border border-[#DFE6E2] rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#DFE6E2]">
            <h2 className="text-base font-semibold text-[#12211C]">{formatMonthId(monthKey)}</h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Bulan sebelumnya"
                className="p-1.5 rounded-lg border border-[#CFD8D4] hover:bg-[#F5F7F6] text-[#3C4F48] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const n = new Date();
                  setCalYear(n.getFullYear());
                  setCalMonth(n.getMonth());
                }}
                className="px-2.5 py-1.5 rounded-lg border border-[#CFD8D4] hover:bg-[#F5F7F6] text-xs font-medium text-[#3C4F48] cursor-pointer"
              >
                Hari Ini
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Bulan berikutnya"
                className="p-1.5 rounded-lg border border-[#CFD8D4] hover:bg-[#F5F7F6] text-[#3C4F48] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 border-b border-[#DFE6E2] bg-[#F8FAF9] text-center text-xs font-medium text-[#52675F]">
            {['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((d) => (
              <div key={d} className="py-2">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-[#EEF2F0]">
            {calendarCells.map((cell, i) => {
              const isToday = cell.dateStr === getTodayStr();
              return (
                <div
                  key={i}
                  className={`min-h-[96px] p-1.5 sm:p-2 ${
                    cell.day === null ? 'bg-[#FAFBFB]' : 'bg-white'
                  }`}
                >
                  {cell.day !== null && (
                    <>
                      <div className="flex items-center justify-between mb-1">
                        <span
                          className={`text-xs font-mono tabular-nums ${
                            isToday
                              ? 'px-1.5 py-0.5 rounded bg-[#0F6B5B] text-white font-semibold'
                              : 'text-[#52675F]'
                          }`}
                        >
                          {cell.day}
                        </span>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => openCreate(cell.dateStr || undefined)}
                            title="Tambah jadwal pada tanggal ini"
                            className="text-[11px] text-[#7A8C85] hover:text-[#0F6B5B] cursor-pointer"
                          >
                            +
                          </button>
                        )}
                      </div>
                      <div className="space-y-1">
                        {cell.items.map((ag) => (
                          <button
                            key={ag.id}
                            type="button"
                            onClick={() => (canManage ? openEdit(ag) : setViewingAgenda(ag))}
                            className={`w-full text-left px-1.5 py-1 rounded text-[11px] leading-tight truncate cursor-pointer border ${
                              ag.status === 'Selesai'
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                : 'bg-[#ECF5F2] border-[#C5DDD5] text-[#0B5447]'
                            }`}
                          >
                            {ag.kategori === 'instansi'
                              ? `${ag.desa} · ${ag.namaInstansi || ag.tempat}`
                              : ag.kategori === 'sekolah'
                                ? `${ag.desa} · ${ag.namaSekolah || ag.tempat}`
                                : ag.kategori === 'pondok'
                                  ? `${ag.desa} · ${ag.namaPondok || ag.tempat}`
                                  : `${ag.desa}: ${ag.judul}`}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Bulk Upload Jadwal Modal */}
      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#061C17]/55" role="dialog" aria-modal="true">
          <div className="bg-white border border-[#DCE4E0] rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6ECE9] sticky top-0 bg-white">
              <div>
                <h2 className="text-base font-semibold text-[#12211C]">
                  Upload Jadwal CKG Banyak (Excel / CSV)
                </h2>
                <p className="text-xs text-[#61756E] mt-0.5">
                  Kolom wajib: Judul, Kategori, Tanggal (YYYY-MM-DD), Desa (12 desa), Tempat / Nama Instansi / Nama Sekolah / Nama Pondok
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="p-1.5 rounded-lg text-[#52675F] hover:bg-[#F1F5F3] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#F4F8F6] border border-dashed border-[#A8C2B8]">
                <div>
                  <p className="text-xs font-semibold text-[#12211C]">
                    {fileName ? `File dipilih: ${fileName}` : 'Pilih file jadwal .xlsx, .xls, atau .csv'}
                  </p>
                  <p className="text-[11px] text-[#61756E] mt-0.5">
                    Desa harus sesuai 12 desa wilayah kerja UPT Puskesmas Kebonagung.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadTemplate('csv')}
                    className="px-3 py-1.5 rounded-lg border border-[#CFD8D4] bg-white text-xs font-medium text-[#3C4F48] cursor-pointer"
                  >
                    Template CSV
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0F6B5B] hover:bg-[#0B5447] text-white text-xs font-medium cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Pilih File
                  </button>
                </div>
              </div>

              {importError && (
                <div role="alert" className="px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                  {importError}
                </div>
              )}

              {importResult && (
                <div className="p-4 rounded-xl bg-[#ECF5F2] border border-[#BBDAD0] text-xs text-[#0B5447] space-y-2">
                  <p className="font-semibold">
                    Hasil unggah jadwal: {importResult.inserted} berhasil ditambahkan · {importResult.skipped} dilewati
                  </p>
                  {importResult.errors.length > 0 && (
                    <ul className="list-disc list-inside text-rose-800 space-y-0.5 max-h-28 overflow-y-auto">
                      {importResult.errors.map((err, idx) => (
                        <li key={idx}>
                          Baris {err.row} ({err.judul}): {err.message}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {parsedRows.length > 0 && (
                <div className="border border-[#DFE6E2] rounded-xl overflow-hidden">
                  <div className="px-3.5 py-2 bg-[#F8FAF9] border-b border-[#DFE6E2] text-xs font-medium text-[#52675F]">
                    Pratinjau {parsedRows.length} jadwal dari file
                  </div>
                  <div className="max-h-56 overflow-y-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-white border-b border-[#EEF2F0] text-left text-[#61756E]">
                          <th className="py-2 px-3">Tanggal</th>
                          <th className="py-2 px-3">Judul</th>
                          <th className="py-2 px-3">Kategori</th>
                          <th className="py-2 px-3">Desa</th>
                          <th className="py-2 px-3">Tempat / Instansi / Sekolah / Pondok</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF2F0]">
                        {parsedRows.slice(0, 50).map((r, i) => (
                          <tr key={i}>
                            <td className="py-1.5 px-3 font-mono text-[#12211C] whitespace-nowrap">
                              {r.tanggal || '(kosong)'}
                            </td>
                            <td className="py-1.5 px-3 text-[#12211C]">{r.judul || '(kosong)'}</td>
                            <td className="py-1.5 px-3 text-[#52675F]">{r.kategori}</td>
                            <td className="py-1.5 px-3 text-[#12211C]">{r.desa || '(kosong)'}</td>
                            <td className="py-1.5 px-3 text-[#52675F]">
                              {r.kategori === 'instansi'
                                ? r.namaInstansi || r.tempat || '(kosong)'
                                : r.kategori === 'sekolah'
                                  ? r.namaSekolah || r.tempat || '(kosong)'
                                  : r.kategori === 'pondok'
                                    ? r.namaPondok || r.tempat || '(kosong)'
                                    : r.tempat || '(kosong)'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2.5 pt-2 border-t border-[#E6ECE9]">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#CFD8D4] text-sm font-medium text-[#3C4F48] cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  disabled={parsedRows.length === 0 || importing}
                  onClick={handleBulkImport}
                  className="px-4 py-2 rounded-lg bg-[#0F6B5B] hover:bg-[#0B5447] disabled:opacity-50 text-sm font-medium text-white cursor-pointer"
                >
                  {importing ? 'Mengunggah...' : `Impor ${parsedRows.length} Jadwal`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Agenda Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#061C17]/55" role="dialog" aria-modal="true">
          <div className="bg-white border border-[#DCE4E0] rounded-2xl w-full max-w-xl max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6ECE9] sticky top-0 bg-white">
              <h2 className="text-lg font-semibold text-[#12211C]">
                {editing ? 'Edit Jadwal Agenda CKG' : 'Tambah Jadwal Agenda CKG'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[#52675F] hover:bg-[#F1F5F3] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveAgenda} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">Judul Agenda</label>
                <input
                  type="text"
                  required
                  value={judul}
                  onChange={(e) => setJudul(e.target.value)}
                  placeholder="Contoh: CKG ILP Balai Desa Plumbungan"
                  className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm focus:border-[#0F6B5B] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">Kategori</label>
                  <select
                    value={kategori}
                    onChange={(e) => setKategori(e.target.value as CkgCategory)}
                    className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm bg-white focus:border-[#0F6B5B] focus:outline-none"
                  >
                    <option value="masyarakat">CKG Masyarakat</option>
                    <option value="instansi">CKG Instansi</option>
                    <option value="sekolah">CKG Sekolah</option>
                    <option value="pondok">CKG Pondok</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                    Desa (12 Desa Wilayah Kerja)
                  </label>
                  <select
                    value={desa}
                    onChange={(e) => setDesa(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm bg-white focus:border-[#0F6B5B] focus:outline-none"
                  >
                    {DESA_LIST.map((d) => (
                      <option key={d} value={d}>
                        Desa {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">Tanggal</label>
                  <input
                    type="date"
                    required
                    value={tanggal}
                    onChange={(e) => setTanggal(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm font-mono focus:border-[#0F6B5B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">Mulai</label>
                  <input
                    type="time"
                    value={waktuMulai}
                    onChange={(e) => setWaktuMulai(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm font-mono focus:border-[#0F6B5B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">Selesai</label>
                  <input
                    type="time"
                    value={waktuSelesai}
                    onChange={(e) => setWaktuSelesai(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm font-mono focus:border-[#0F6B5B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {kategori === 'instansi' ? (
                  <div>
                    <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                      Nama Instansi (Wajib)
                    </label>
                    <input
                      type="text"
                      required
                      value={namaInstansi}
                      onChange={(e) => setNamaInstansi(e.target.value)}
                      placeholder="Contoh: Kantor Kecamatan, Polsek, Koramil, KUA"
                      className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm focus:border-[#0F6B5B] focus:outline-none"
                    />
                  </div>
                ) : kategori === 'sekolah' ? (
                  <div>
                    <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                      Nama Sekolah (Wajib)
                    </label>
                    <input
                      type="text"
                      required
                      value={namaSekolah}
                      onChange={(e) => setNamaSekolah(e.target.value)}
                      placeholder="Contoh: SDN 1 Kebonagung / MTsN Kebonagung"
                      className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm focus:border-[#0F6B5B] focus:outline-none"
                    />
                  </div>
                ) : kategori === 'pondok' ? (
                  <div>
                    <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                      Nama Pondok Pesantren (Wajib)
                    </label>
                    <input
                      type="text"
                      required
                      value={namaPondok}
                      onChange={(e) => setNamaPondok(e.target.value)}
                      placeholder="Contoh: Pondok Pesantren Al-Falah"
                      className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm focus:border-[#0F6B5B] focus:outline-none"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                      Tempat / Posyandu / Lokasi
                    </label>
                    <input
                      type="text"
                      required
                      value={tempat}
                      onChange={(e) => setTempat(e.target.value)}
                      placeholder="Contoh: ILP / Posyandu Lansia / Pos UKK"
                      className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm focus:border-[#0F6B5B] focus:outline-none"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">Estimasi Sasaran</label>
                  <input
                    type="number"
                    min={0}
                    value={estimasiSasaran}
                    onChange={(e) => setEstimasiSasaran(e.target.value)}
                    placeholder="0"
                    className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm font-mono focus:border-[#0F6B5B] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                  {kategori === 'sekolah'
                    ? 'Alamat Sekolah'
                    : kategori === 'pondok'
                      ? 'Alamat Pondok'
                      : 'Alamat (Opsional)'}
                </label>
                <input
                  type="text"
                  value={alamat}
                  onChange={(e) => setAlamat(e.target.value)}
                  placeholder={
                    kategori === 'sekolah'
                      ? 'Alamat lengkap sekolah'
                      : kategori === 'pondok'
                        ? 'Alamat lengkap pondok pesantren'
                        : 'Alamat lengkap lokasi kegiatan'
                  }
                  className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm focus:border-[#0F6B5B] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                    Rencana Petugas CKG
                  </label>
                  <input
                    type="text"
                    value={petugasRencana}
                    onChange={(e) => setPetugasRencana(e.target.value)}
                    placeholder="Nama petugas yang dijadwalkan"
                    className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm focus:border-[#0F6B5B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">Status Jadwal</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as AgendaStatus)}
                    className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm bg-white focus:border-[#0F6B5B] focus:outline-none"
                  >
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">Keterangan</label>
                <textarea
                  rows={2}
                  value={keterangan}
                  onChange={(e) => setKeterangan(e.target.value)}
                  placeholder="Persiapan logistik, alat, atau koordinasi lintas sektor"
                  className="w-full p-3 rounded-lg border border-[#CFD8D4] text-sm focus:border-[#0F6B5B] focus:outline-none"
                />
              </div>

              {formError && (
                <div role="alert" className="px-3.5 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-2.5 pt-3 border-t border-[#E6ECE9]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#CFD8D4] text-sm font-medium text-[#3C4F48] hover:bg-[#F5F7F6] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-[#0F6B5B] hover:bg-[#0B5447] text-sm font-medium text-white cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Jadwal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Complete Agenda Modal */}
      {completingAgenda && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#061C17]/55" role="dialog" aria-modal="true">
          <div className="bg-white border border-[#DCE4E0] rounded-2xl w-full max-w-lg shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6ECE9]">
              <div>
                <h2 className="text-base font-semibold text-[#12211C]">Catat Realisasi Kegiatan</h2>
                <p className="text-xs text-[#61756E] mt-0.5">{completingAgenda.judul}</p>
              </div>
              <button
                type="button"
                onClick={() => setCompletingAgenda(null)}
                className="p-1.5 rounded-lg text-[#52675F] hover:bg-[#F1F5F3] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCompleteSubmit} className="p-6 space-y-4">
              {completingAgenda.kategori === 'masyarakat' && (
                <div>
                  <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                    Jenis Tempat / Kegiatan CKG Masyarakat
                  </label>
                  <select
                    value={compPlaceType}
                    onChange={(e) => setCompPlaceType(e.target.value as MasyarakatPlaceType)}
                    className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm bg-white"
                  >
                    {MASYARAKAT_PLACE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">Sasaran</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={compSasaran}
                    onChange={(e) => setCompSasaran(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">Peserta Hadir</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={compHadir}
                    onChange={(e) => setCompHadir(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                  Nama Petugas CKG
                </label>
                <textarea
                  rows={2}
                  required
                  value={compPetugas}
                  onChange={(e) => setCompPetugas(e.target.value)}
                  className="w-full p-3 rounded-lg border border-[#CFD8D4] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">Catatan</label>
                <textarea
                  rows={2}
                  value={compCatatan}
                  onChange={(e) => setCompCatatan(e.target.value)}
                  className="w-full p-3 rounded-lg border border-[#CFD8D4] text-sm"
                />
              </div>

              {compError && (
                <div role="alert" className="px-3.5 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                  {compError}
                </div>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setCompletingAgenda(null)}
                  className="px-4 py-2 rounded-lg border border-[#CFD8D4] text-sm font-medium text-[#3C4F48] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={completing}
                  className="px-4 py-2 rounded-lg bg-[#0F6B5B] hover:bg-[#0B5447] text-sm font-medium text-white cursor-pointer"
                >
                  {completing ? 'Menyimpan...' : 'Simpan & Tandai Selesai'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Read-only Agenda Detail Modal (for Karyawan) */}
      {viewingAgenda && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#061C17]/55" role="dialog" aria-modal="true">
          <div className="bg-white border border-[#DCE4E0] rounded-2xl w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6ECE9]">
              <div>
                <p className={`text-xs font-semibold ${STATUS_TEXT_COLOR[viewingAgenda.status]}`}>
                  {viewingAgenda.status} · {CATEGORY_LABELS[viewingAgenda.kategori]}
                </p>
                <h2 className="text-base font-semibold text-[#12211C] mt-0.5">
                  {viewingAgenda.judul}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setViewingAgenda(null)}
                aria-label="Tutup detail jadwal"
                className="p-1.5 rounded-lg text-[#52675F] hover:bg-[#F1F5F3] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-3 text-xs text-[#364A42]">
              <div className="flex justify-between gap-4">
                <span className="text-[#61756E]">Tanggal</span>
                <span className="font-mono font-medium text-[#12211C]">
                  {formatDateId(viewingAgenda.tanggal)}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#61756E]">Waktu</span>
                <span className="font-mono text-[#12211C]">
                  {viewingAgenda.waktuMulai} – {viewingAgenda.waktuSelesai}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#61756E]">Wilayah Desa</span>
                <span className="font-medium text-[#12211C]">Desa {viewingAgenda.desa}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#61756E]">
                  {viewingAgenda.kategori === 'instansi'
                    ? 'Nama Instansi'
                    : viewingAgenda.kategori === 'sekolah'
                      ? 'Nama Sekolah'
                      : viewingAgenda.kategori === 'pondok'
                        ? 'Nama Pondok'
                        : 'Tempat'}
                </span>
                <span className="font-medium text-[#12211C] text-right">
                  {viewingAgenda.kategori === 'instansi'
                    ? viewingAgenda.namaInstansi || viewingAgenda.tempat
                    : viewingAgenda.kategori === 'sekolah'
                      ? viewingAgenda.namaSekolah || viewingAgenda.tempat
                      : viewingAgenda.kategori === 'pondok'
                        ? viewingAgenda.namaPondok || viewingAgenda.tempat
                        : viewingAgenda.tempat}
                </span>
              </div>
              {viewingAgenda.alamat && (
                <div className="flex justify-between gap-4">
                  <span className="text-[#61756E]">Alamat</span>
                  <span className="text-[#12211C] text-right">{viewingAgenda.alamat}</span>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <span className="text-[#61756E]">Estimasi Sasaran</span>
                <span className="font-mono font-semibold text-[#12211C]">
                  {formatNumber(viewingAgenda.estimasiSasaran)}
                </span>
              </div>
              {viewingAgenda.petugasRencana && (
                <div className="flex justify-between gap-4">
                  <span className="text-[#61756E]">Rencana Petugas</span>
                  <span className="text-[#12211C] text-right">{viewingAgenda.petugasRencana}</span>
                </div>
              )}
              {viewingAgenda.keterangan && (
                <div className="pt-2 border-t border-[#EEF2F0]">
                  <p className="text-[#61756E] mb-1">Keterangan</p>
                  <p className="text-[#12211C] leading-relaxed">{viewingAgenda.keterangan}</p>
                </div>
              )}
              <div className="pt-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => setViewingAgenda(null)}
                  className="px-4 py-2 rounded-lg border border-[#CFD8D4] text-xs font-medium text-[#3C4F48] cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
