import React, { useMemo, useState, useEffect } from 'react';
import { Plus, Search, Pencil, Trash2, X } from 'lucide-react';
import { api } from '../api/client.ts';
import type { CkgActivity, CkgCategory, MasyarakatPlaceType, PublicUser } from '../types.ts';
import {
  CATEGORY_LABELS,
  DESA_LIST,
  JENJANG_SEKOLAH_OPTIONS,
  MASYARAKAT_PLACE_OPTIONS,
  canManageScheduleAndEntries,
  formatActivityLocation,
  formatDateId,
  formatNumber,
} from '../data/kebonagung.ts';

interface ActivitiesViewProps {
  activities: CkgActivity[];
  currentUser: PublicUser;
  onChanged: () => Promise<void>;
  openCreateOnMount?: boolean;
  onClearOpenCreate?: () => void;
}

interface ActivityFormState {
  kategori: CkgCategory;
  tanggal: string;
  desa: string;
  tempatMasyarakatType: MasyarakatPlaceType;
  tempatMasyarakatCustom: string;
  tempatInstansi: string;
  namaSekolah: string;
  alamatSekolah: string;
  jenjangSekolah: string;
  namaPondok: string;
  alamatPondok: string;
  sasaran: string;
  pesertaHadir: string;
  petugasCkg: string;
  catatan: string;
}

function getTodayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function createEmptyForm(kategori: CkgCategory = 'masyarakat'): ActivityFormState {
  return {
    kategori,
    tanggal: getTodayStr(),
    desa: 'Kebonagung',
    tempatMasyarakatType: 'ILP',
    tempatMasyarakatCustom: '',
    tempatInstansi: '',
    namaSekolah: '',
    alamatSekolah: '',
    jenjangSekolah: 'SD/MI',
    namaPondok: '',
    alamatPondok: '',
    sasaran: '',
    pesertaHadir: '',
    petugasCkg: '',
    catatan: '',
  };
}

export function ActivitiesView({
  activities,
  currentUser,
  onChanged,
  openCreateOnMount,
  onClearOpenCreate,
}: ActivitiesViewProps) {
  const [filterKategori, setFilterKategori] = useState<'semua' | CkgCategory>('semua');
  const [filterDesa, setFilterDesa] = useState<string>('semua');
  const [searchQuery, setSearchQuery] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CkgActivity | null>(null);
  const [form, setForm] = useState<ActivityFormState>(createEmptyForm());
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [confirmDelete, setConfirmDelete] = useState<CkgActivity | null>(null);
  const [deleting, setDeleting] = useState(false);
  const canManage = canManageScheduleAndEntries(currentUser.role);

  useEffect(() => {
    if (openCreateOnMount) {
      setEditing(null);
      setForm(createEmptyForm(filterKategori === 'semua' ? 'masyarakat' : filterKategori));
      setFormError(null);
      setModalOpen(true);
      onClearOpenCreate?.();
    }
  }, [openCreateOnMount, filterKategori, onClearOpenCreate]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activities.filter((a) => {
      if (filterKategori !== 'semua' && a.kategori !== filterKategori) return false;
      if (filterDesa !== 'semua' && a.desa !== filterDesa) return false;
      if (q) {
        const hay = [
          a.desa,
          formatActivityLocation(a),
          a.tempatInstansi || '',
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
    });
  }, [activities, filterKategori, filterDesa, searchQuery]);

  const totals = useMemo(() => {
    const sasaran = filtered.reduce((s, a) => s + a.sasaran, 0);
    const hadir = filtered.reduce((s, a) => s + a.pesertaHadir, 0);
    const pct = sasaran > 0 ? Math.round((hadir / sasaran) * 1000) / 10 : 0;
    return { sasaran, hadir, pct };
  }, [filtered]);

  const openCreateModal = () => {
    setEditing(null);
    setForm(createEmptyForm(filterKategori === 'semua' ? 'masyarakat' : filterKategori));
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (act: CkgActivity) => {
    setEditing(act);
    setForm({
      kategori: act.kategori,
      tanggal: act.tanggal,
      desa: act.desa,
      tempatMasyarakatType: act.tempatMasyarakatType || 'ILP',
      tempatMasyarakatCustom: act.tempatMasyarakatCustom || '',
      tempatInstansi: act.tempatInstansi || '',
      namaSekolah: act.namaSekolah || '',
      alamatSekolah: act.alamatSekolah || '',
      jenjangSekolah: act.jenjangSekolah || 'SD/MI',
      namaPondok: act.namaPondok || '',
      alamatPondok: act.alamatPondok || '',
      sasaran: String(act.sasaran),
      pesertaHadir: String(act.pesertaHadir),
      petugasCkg: act.petugasCkg,
      catatan: act.catatan || '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const sasaranNum = Number(form.sasaran);
    const hadirNum = Number(form.pesertaHadir);
    if (form.sasaran === '' || Number.isNaN(sasaranNum) || sasaranNum < 0) {
      setFormError('Masukkan jumlah Sasaran yang valid (angka >= 0).');
      return;
    }
    if (form.pesertaHadir === '' || Number.isNaN(hadirNum) || hadirNum < 0) {
      setFormError('Masukkan jumlah Peserta Hadir yang valid (angka >= 0).');
      return;
    }
    if (!form.petugasCkg.trim()) {
      setFormError('Nama Petugas CKG wajib diisi.');
      return;
    }

    if (form.kategori === 'masyarakat' && form.tempatMasyarakatType === 'Lainnya' && !form.tempatMasyarakatCustom.trim()) {
      setFormError('Harap isi nama tempat CKG lainnya.');
      return;
    }
    if (form.kategori === 'instansi' && !form.tempatInstansi.trim()) {
      setFormError('Harap isi Nama Instansi.');
      return;
    }
    if (form.kategori === 'sekolah') {
      if (!form.namaSekolah.trim()) {
        setFormError('Harap isi Nama Sekolah.');
        return;
      }
      if (!form.alamatSekolah.trim()) {
        setFormError('Harap isi Alamat Sekolah.');
        return;
      }
    }

    if (form.kategori === 'pondok') {
      if (!form.namaPondok.trim()) {
        setFormError('Harap isi Nama Pondok.');
        return;
      }
      if (!form.alamatPondok.trim()) {
        setFormError('Harap isi Alamat Pondok.');
        return;
      }
    }

    const payload = {
      kategori: form.kategori,
      tanggal: form.tanggal,
      desa: form.desa,
      tempatMasyarakatType: form.kategori === 'masyarakat' ? form.tempatMasyarakatType : null,
      tempatMasyarakatCustom:
        form.kategori === 'masyarakat' ? form.tempatMasyarakatCustom.trim() || null : null,
      tempatInstansi: form.kategori === 'instansi' ? form.tempatInstansi.trim() : null,
      namaSekolah: form.kategori === 'sekolah' ? form.namaSekolah.trim() : null,
      alamatSekolah: form.kategori === 'sekolah' ? form.alamatSekolah.trim() : null,
      jenjangSekolah: form.kategori === 'sekolah' ? form.jenjangSekolah : null,
      namaPondok: form.kategori === 'pondok' ? form.namaPondok.trim() : null,
      alamatPondok: form.kategori === 'pondok' ? form.alamatPondok.trim() : null,
      sasaran: Math.round(sasaranNum),
      pesertaHadir: Math.round(hadirNum),
      petugasCkg: form.petugasCkg.trim(),
      catatan: form.catatan.trim(),
    };

    setSaving(true);
    try {
      if (editing) {
        await api.updateActivity(editing.id, payload);
      } else {
        await api.createActivity(payload);
      }
      await onChanged();
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan kegiatan.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await api.deleteActivity(confirmDelete.id);
      await onChanged();
      setConfirmDelete(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menghapus data.');
      setConfirmDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#14201C] tracking-tight">Kegiatan CKG</h1>
          <p className="text-sm text-[#5A6B65] mt-1">
            Pencatatan pelaksanaan CKG Masyarakat, Instansi, Sekolah, dan Pondok di Kecamatan Kebonagung.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F6B5B] hover:bg-[#0B5447] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Tambah Kegiatan
        </button>
      </div>

      {/* Interactive Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-[#E9EFEC] rounded-lg overflow-x-auto max-w-full">
          {(
            [
              { id: 'semua', label: 'Semua' },
              { id: 'masyarakat', label: 'CKG Masyarakat' },
              { id: 'instansi', label: 'CKG Instansi' },
              { id: 'sekolah', label: 'CKG Sekolah' },
              { id: 'pondok', label: 'CKG Pondok' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterKategori(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filterKategori === tab.id
                  ? 'bg-white text-[#14201C] shadow-xs'
                  : 'text-[#52635D] hover:text-[#14201C]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <select
            aria-label="Filter Desa"
            value={filterDesa}
            onChange={(e) => setFilterDesa(e.target.value)}
            className="h-9 px-3 rounded-lg border border-[#CFD8D4] bg-white text-xs font-medium text-[#14201C] focus:border-[#0F6B5B] focus:outline-none"
          >
            <option value="semua">Semua Desa ({DESA_LIST.length})</option>
            {DESA_LIST.map((desa) => (
              <option key={desa} value={desa}>
                Desa {desa}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-[#6B7D76] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari tempat, instansi, sekolah, pondok, petugas..."
              className="h-9 w-full sm:w-64 pl-8 pr-3 rounded-lg border border-[#CFD8D4] bg-white text-xs text-[#14201C] placeholder:text-[#8A9993] focus:border-[#0F6B5B] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Inline Summary Line */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#52635D] px-1">
        <span>
          Menampilkan <strong className="font-mono tabular-nums text-[#14201C]">{filtered.length}</strong> kegiatan
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Total Sasaran: <strong className="font-mono tabular-nums text-[#14201C]">{formatNumber(totals.sasaran)}</strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Peserta Hadir: <strong className="font-mono tabular-nums text-[#0F6B5B]">{formatNumber(totals.hadir)}</strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Kehadiran: <strong className="font-mono tabular-nums text-[#14201C]">{totals.pct}%</strong>
        </span>
      </div>

      {/* Data Table */}
      <div className="bg-white border border-[#E2E8E4] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <p className="text-sm font-medium text-[#14201C]">
              Tidak ada data kegiatan yang cocok
            </p>
            <p className="text-xs text-[#64756F] mt-1">
              Ubah filter pencarian atau catat kegiatan CKG baru untuk mulai merekap.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F6B5B] hover:bg-[#0B5447] text-white text-xs font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Catat Kegiatan Pertama
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-[#F8FAF9] border-b border-[#E2E8E4] text-left text-xs font-medium text-[#52635D]">
                  <th className="py-3 pl-4 pr-3 whitespace-nowrap">Tanggal</th>
                  <th className="py-3 px-3 whitespace-nowrap">Kategori</th>
                  <th className="py-3 px-3 whitespace-nowrap">Desa</th>
                  <th className="py-3 px-3 min-w-[200px]">
                    {filterKategori === 'instansi'
                      ? 'Nama Instansi'
                      : filterKategori === 'sekolah'
                        ? 'Nama Sekolah & Alamat'
                        : filterKategori === 'pondok'
                          ? 'Nama Pondok & Alamat'
                          : 'Tempat / Instansi / Sekolah / Pondok'}
                  </th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Sasaran</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Hadir</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">%</th>
                  <th className={`py-3 pl-3 ${canManage ? 'pr-3' : 'pr-4'} min-w-[180px]`}>Nama Petugas CKG</th>
                  {canManage && (
                    <th className="py-3 pl-3 pr-4 text-right whitespace-nowrap">Aksi</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F0]">
                {filtered.map((act) => {
                  const pct = act.sasaran > 0 ? Math.round((act.pesertaHadir / act.sasaran) * 100) : 0;
                  return (
                    <tr key={act.id} className="hover:bg-[#F8FAF9] transition-colors align-top">
                      <td className="py-3 pl-4 pr-3 font-mono tabular-nums text-xs text-[#52635D] whitespace-nowrap">
                        {formatDateId(act.tanggal)}
                      </td>
                      <td className="py-3 px-3 text-xs font-medium text-[#14201C] whitespace-nowrap">
                        {CATEGORY_LABELS[act.kategori]}
                      </td>
                      <td className="py-3 px-3 text-xs text-[#14201C] whitespace-nowrap">
                        {act.desa}
                      </td>
                      <td className="py-3 px-3">
                        <p className="text-xs font-medium text-[#14201C]">
                          {act.kategori === 'instansi'
                            ? `Instansi: ${act.tempatInstansi || '-'}`
                            : act.kategori === 'sekolah'
                              ? `Sekolah: ${act.namaSekolah || '-'}${act.jenjangSekolah ? ` (${act.jenjangSekolah})` : ''}`
                              : act.kategori === 'pondok'
                                ? `Pondok: ${act.namaPondok || '-'}`
                                : formatActivityLocation(act)}
                        </p>
                        {act.kategori === 'sekolah' && act.alamatSekolah && (
                          <p className="text-[11px] text-[#64756F] mt-0.5 leading-snug">
                            {act.alamatSekolah}
                          </p>
                        )}
                        {act.kategori === 'pondok' && act.alamatPondok && (
                          <p className="text-[11px] text-[#64756F] mt-0.5 leading-snug">
                            {act.alamatPondok}
                          </p>
                        )}
                        {act.kategori === 'masyarakat' && act.tempatMasyarakatType === 'Lainnya' && (
                          <p className="text-[11px] text-[#64756F] mt-0.5">Lokasi lain (kustom)</p>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-[#52635D]">
                        {formatNumber(act.sasaran)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-xs font-semibold text-[#14201C]">
                        {formatNumber(act.pesertaHadir)}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums text-xs font-medium ${
                          pct >= 80
                            ? 'text-emerald-800'
                            : pct >= 50
                              ? 'text-amber-800'
                              : 'text-red-800'
                        }`}
                      >
                        {pct}%
                      </td>
                      <td className={`py-3 pl-3 ${canManage ? 'pr-3' : 'pr-4'} text-xs text-[#3C4F48] leading-snug`}>
                        {act.petugasCkg}
                      </td>
                      {canManage && (
                        <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(act)}
                              title="Edit Kegiatan"
                              aria-label="Edit Kegiatan"
                              className="p-1.5 rounded-md text-[#52635D] hover:text-[#0F6B5B] hover:bg-[#ECF5F2] transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(act)}
                              title="Hapus Kegiatan"
                              aria-label="Hapus Kegiatan"
                              className="p-1.5 rounded-md text-[#52635D] hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B1B16]/45 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="activity-modal-title"
        >
          <div className="bg-white border border-[#DCE4E0] rounded-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6ECE9] sticky top-0 bg-white z-10">
              <h2 id="activity-modal-title" className="text-lg font-semibold text-[#14201C]">
                {editing ? 'Edit Kegiatan CKG' : 'Catat Kegiatan CKG Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup formulir"
                className="p-1.5 rounded-lg text-[#5A6B65] hover:bg-[#F1F5F3] hover:text-[#14201C] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              {/* Category Selector */}
              <div>
                <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                  Jenis Kegiatan CKG
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['masyarakat', 'instansi', 'sekolah', 'pondok'] as const).map((kat) => (
                    <button
                      key={kat}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, kategori: kat }))}
                      className={`py-2.5 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                        form.kategori === kat
                          ? 'bg-[#ECF5F2] border-[#0F6B5B] text-[#0B5447]'
                          : 'bg-white border-[#CFD8D4] text-[#52635D] hover:border-[#9EB0A8]'
                      }`}
                    >
                      {CATEGORY_LABELS[kat]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="act-tanggal" className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                    Tanggal Kegiatan
                  </label>
                  <input
                    id="act-tanggal"
                    type="date"
                    required
                    value={form.tanggal}
                    onChange={(e) => setForm((f) => ({ ...f, tanggal: e.target.value }))}
                    className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm font-mono text-[#14201C] focus:border-[#0F6B5B] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="act-desa" className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                    Wilayah Desa (Kec. Kebonagung)
                  </label>
                  <select
                    id="act-desa"
                    value={form.desa}
                    onChange={(e) => setForm((f) => ({ ...f, desa: e.target.value }))}
                    className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm text-[#14201C] bg-white focus:border-[#0F6B5B] focus:outline-none"
                  >
                    {DESA_LIST.map((desa) => (
                      <option key={desa} value={desa}>
                        Desa {desa}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Dynamic fields per Category */}
              {form.kategori === 'masyarakat' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <div>
                    <label htmlFor="act-place-type" className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                      Pilihan Tempat / Kegiatan CKG Masyarakat
                    </label>
                    <select
                      id="act-place-type"
                      value={form.tempatMasyarakatType}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          tempatMasyarakatType: e.target.value as MasyarakatPlaceType,
                        }))
                      }
                      className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm text-[#14201C] bg-white focus:border-[#0F6B5B] focus:outline-none"
                    >
                      {MASYARAKAT_PLACE_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="act-place-custom" className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                      {form.tempatMasyarakatType === 'Lainnya'
                        ? 'Entri Tempat CKG Lainnya (Wajib)'
                        : 'Tambahan Nama Tempat / Dusun (Opsional)'}
                    </label>
                    <input
                      id="act-place-custom"
                      type="text"
                      required={form.tempatMasyarakatType === 'Lainnya'}
                      value={form.tempatMasyarakatCustom}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, tempatMasyarakatCustom: e.target.value }))
                      }
                      placeholder={
                        form.tempatMasyarakatType === 'Lainnya'
                          ? 'Misal: Halaman Masjid / Balai Warga'
                          : 'Misal: Posyandu Melati Dusun Krajan'
                      }
                      className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm text-[#14201C] placeholder:text-[#8A9993] focus:border-[#0F6B5B] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {form.kategori === 'instansi' && (
                <div>
                  <label htmlFor="act-instansi" className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                    Nama Instansi (Wajib)
                  </label>
                  <input
                    id="act-instansi"
                    type="text"
                    required
                    value={form.tempatInstansi}
                    onChange={(e) => setForm((f) => ({ ...f, tempatInstansi: e.target.value }))}
                    placeholder="Contoh: Kantor Kecamatan Kebonagung, Polsek, Koramil, KUA"
                    className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm text-[#14201C] placeholder:text-[#8A9993] focus:border-[#0F6B5B] focus:outline-none"
                  />
                </div>
              )}

              {form.kategori === 'sekolah' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <label htmlFor="act-sekolah-nama" className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                        Nama Sekolah (Wajib)
                      </label>
                      <input
                        id="act-sekolah-nama"
                        type="text"
                        required
                        value={form.namaSekolah}
                        onChange={(e) => setForm((f) => ({ ...f, namaSekolah: e.target.value }))}
                        placeholder="Contoh: SDN 1 Kebonagung / SMPN 1 Kebonagung"
                        className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm text-[#14201C] placeholder:text-[#8A9993] focus:border-[#0F6B5B] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="act-sekolah-jenjang" className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                        Jenjang
                      </label>
                      <select
                        id="act-sekolah-jenjang"
                        value={form.jenjangSekolah}
                        onChange={(e) => setForm((f) => ({ ...f, jenjangSekolah: e.target.value }))}
                        className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm text-[#14201C] bg-white focus:border-[#0F6B5B] focus:outline-none"
                      >
                        {JENJANG_SEKOLAH_OPTIONS.map((j) => (
                          <option key={j} value={j}>
                            {j}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="act-sekolah-alamat" className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                      Alamat Sekolah (Wajib)
                    </label>
                    <input
                      id="act-sekolah-alamat"
                      type="text"
                      required
                      value={form.alamatSekolah}
                      onChange={(e) => setForm((f) => ({ ...f, alamatSekolah: e.target.value }))}
                      placeholder="Contoh: Jl. Raya Kebonagung RT 02 RW 01, Desa Kebonagung"
                      className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm text-[#14201C] placeholder:text-[#8A9993] focus:border-[#0F6B5B] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {form.kategori === 'pondok' && (
                <div className="space-y-4">
                  <div>
                    <label htmlFor="act-pondok-nama" className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                      Nama Pondok Pesantren (Wajib)
                    </label>
                    <input
                      id="act-pondok-nama"
                      type="text"
                      required
                      value={form.namaPondok}
                      onChange={(e) => setForm((f) => ({ ...f, namaPondok: e.target.value }))}
                      placeholder="Contoh: Pondok Pesantren Al-Falah Kebonagung"
                      className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm text-[#14201C] placeholder:text-[#8A9993] focus:border-[#0F6B5B] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="act-pondok-alamat" className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                      Alamat Pondok (Wajib)
                    </label>
                    <input
                      id="act-pondok-alamat"
                      type="text"
                      required
                      value={form.alamatPondok}
                      onChange={(e) => setForm((f) => ({ ...f, alamatPondok: e.target.value }))}
                      placeholder="Contoh: Dusun Krajan RT 03 RW 02, Desa Kebonagung"
                      className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm text-[#14201C] placeholder:text-[#8A9993] focus:border-[#0F6B5B] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="act-sasaran" className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                    Jumlah Sasaran (Orang)
                  </label>
                  <input
                    id="act-sasaran"
                    type="number"
                    min={0}
                    required
                    value={form.sasaran}
                    onChange={(e) => setForm((f) => ({ ...f, sasaran: e.target.value }))}
                    placeholder="0"
                    className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm font-mono tabular-nums text-[#14201C] focus:border-[#0F6B5B] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="act-hadir" className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                    Jumlah Peserta Hadir (Orang)
                  </label>
                  <input
                    id="act-hadir"
                    type="number"
                    min={0}
                    required
                    value={form.pesertaHadir}
                    onChange={(e) => setForm((f) => ({ ...f, pesertaHadir: e.target.value }))}
                    placeholder="0"
                    className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm font-mono tabular-nums text-[#14201C] focus:border-[#0F6B5B] focus:outline-none"
                  />
                </div>
              </div>

              {/* Petugas CKG (Free Text) */}
              <div>
                <label htmlFor="act-petugas" className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                  Nama Petugas CKG (Tulis Manual / Bebas)
                </label>
                <textarea
                  id="act-petugas"
                  rows={2}
                  required
                  value={form.petugasCkg}
                  onChange={(e) => setForm((f) => ({ ...f, petugasCkg: e.target.value }))}
                  placeholder="Contoh: dr. Hendra Prasetyo, Siti Rahmawati, A.Md.Keb, Kader Posyandu"
                  className="w-full p-3 rounded-lg border border-[#CFD8D4] text-sm text-[#14201C] placeholder:text-[#8A9993] focus:border-[#0F6B5B] focus:outline-none"
                />
                <p className="text-[11px] text-[#6B7D76] mt-1">
                  Pisahkan dengan tanda koma bila petugas lebih dari satu orang.
                </p>
              </div>

              <div>
                <label htmlFor="act-catatan" className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                  Catatan / Keterangan (Opsional)
                </label>
                <textarea
                  id="act-catatan"
                  rows={2}
                  value={form.catatan}
                  onChange={(e) => setForm((f) => ({ ...f, catatan: e.target.value }))}
                  placeholder="Ringkasan temuan, rujukan, atau kendala di lapangan"
                  className="w-full p-3 rounded-lg border border-[#CFD8D4] text-sm text-[#14201C] placeholder:text-[#8A9993] focus:border-[#0F6B5B] focus:outline-none"
                />
              </div>

              {formError && (
                <div role="alert" className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E6ECE9]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#CFD8D4] bg-white hover:bg-[#F5F7F6] text-sm font-medium text-[#3C4F48] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-[#0F6B5B] hover:bg-[#0B5447] disabled:opacity-60 text-sm font-medium text-white cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan Kegiatan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B1B16]/45" role="dialog" aria-modal="true">
          <div className="bg-white border border-[#DCE4E0] rounded-xl w-full max-w-md p-6 shadow-xl">
            <h3 className="text-base font-semibold text-[#14201C]">Hapus Data Kegiatan?</h3>
            <p className="text-sm text-[#5A6B65] mt-2">
              Data <strong className="text-[#14201C]">{CATEGORY_LABELS[confirmDelete.kategori]}</strong> di Desa {confirmDelete.desa} ({formatDateId(confirmDelete.tanggal)}) akan dihapus permanen.
            </p>
            <div className="flex justify-end gap-2.5 mt-5">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 rounded-lg border border-[#CFD8D4] text-sm font-medium text-[#3C4F48] hover:bg-[#F5F7F6] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-sm font-medium text-white cursor-pointer"
              >
                {deleting ? 'Menghapus...' : 'Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
