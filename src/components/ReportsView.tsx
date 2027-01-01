import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { Download, Printer, FileSpreadsheet } from 'lucide-react';
import type { CkgActivity, CkgCategory, PublicUser, VillageTarget } from '../types.ts';
import {
  CATEGORY_LABELS,
  DESA_LIST,
  PUSKESMAS_ADDRESS,
  PUSKESMAS_NAME,
  canDownloadExports,
  formatActivityLocation,
  formatDateId,
  formatNumber,
  getCapaianLevel,
} from '../data/kebonagung.ts';

interface ReportsViewProps {
  activities: CkgActivity[];
  targets: VillageTarget[];
  currentUser: PublicUser;
}

export function ReportsView({ activities, targets, currentUser }: ReportsViewProps) {
  const allowDownload = canDownloadExports(currentUser.role);
  const [reportTab, setReportTab] = useState<'rekap' | 'rincian'>('rekap');
  const [filterKategori, setFilterKategori] = useState<'semua' | CkgCategory>('semua');
  const [filterDesa, setFilterDesa] = useState<string>('semua');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const filteredActivities = useMemo(() => {
    return activities.filter((a) => {
      if (filterKategori !== 'semua' && a.kategori !== filterKategori) return false;
      if (filterDesa !== 'semua' && a.desa !== filterDesa) return false;
      if (startDate && a.tanggal < startDate) return false;
      if (endDate && a.tanggal > endDate) return false;
      return true;
    });
  }, [activities, filterKategori, filterDesa, startDate, endDate]);

  const villageRecap = useMemo(() => {
    const villages = filterDesa === 'semua' ? DESA_LIST : [filterDesa];
    return villages.map((desa) => {
      const t = targets.find((x) => x.desa === desa);
      const tM = t?.targetMasyarakat || 0;
      const tI = t?.targetInstansi || 0;
      const tS = t?.targetSekolah || 0;
      const tP = t?.targetPondok || 0;
      const target =
        filterKategori === 'masyarakat'
          ? tM
          : filterKategori === 'instansi'
            ? tI
            : filterKategori === 'sekolah'
              ? tS
              : filterKategori === 'pondok'
                ? tP
                : tM + tI + tS + tP;

      const dActs = filteredActivities.filter((a) => a.desa === desa);
      const hadirM = dActs
        .filter((a) => a.kategori === 'masyarakat')
        .reduce((s, a) => s + a.pesertaHadir, 0);
      const hadirI = dActs
        .filter((a) => a.kategori === 'instansi')
        .reduce((s, a) => s + a.pesertaHadir, 0);
      const hadirS = dActs
        .filter((a) => a.kategori === 'sekolah')
        .reduce((s, a) => s + a.pesertaHadir, 0);
      const hadirP = dActs
        .filter((a) => a.kategori === 'pondok')
        .reduce((s, a) => s + a.pesertaHadir, 0);
      const sasaran = dActs.reduce((s, a) => s + a.sasaran, 0);
      const hadir = dActs.reduce((s, a) => s + a.pesertaHadir, 0);
      const pct = target > 0 ? Math.round((hadir / target) * 1000) / 10 : 0;

      return {
        desa,
        kegiatan: dActs.length,
        target,
        sasaran,
        hadirM,
        hadirI,
        hadirS,
        hadirP,
        hadir,
        gap: Math.max(0, target - hadir),
        pct,
      };
    });
  }, [filteredActivities, targets, filterKategori, filterDesa]);

  const grandTotals = useMemo(() => {
    const target = villageRecap.reduce((s, r) => s + r.target, 0);
    const sasaran = villageRecap.reduce((s, r) => s + r.sasaran, 0);
    const hadir = villageRecap.reduce((s, r) => s + r.hadir, 0);
    const hadirM = villageRecap.reduce((s, r) => s + r.hadirM, 0);
    const hadirI = villageRecap.reduce((s, r) => s + r.hadirI, 0);
    const hadirS = villageRecap.reduce((s, r) => s + r.hadirS, 0);
    const hadirP = villageRecap.reduce((s, r) => s + r.hadirP, 0);
    const kegiatan = villageRecap.reduce((s, r) => s + r.kegiatan, 0);
    const pct = target > 0 ? Math.round((hadir / target) * 1000) / 10 : 0;
    return { target, sasaran, hadir, hadirM, hadirI, hadirS, hadirP, kegiatan, pct };
  }, [villageRecap]);

  const exportExcel = () => {
    const wb = XLSX.utils.book_new();

    const recapRows = villageRecap.map((r, i) => ({
      No: i + 1,
      Desa: r.desa,
      'Jumlah Kegiatan': r.kegiatan,
      'Target Tahunan': r.target,
      'Sasaran Kegiatan': r.sasaran,
      'Hadir Masyarakat': r.hadirM,
      'Hadir Instansi': r.hadirI,
      'Hadir Sekolah': r.hadirS,
      'Hadir Pondok': r.hadirP,
      'Total Hadir': r.hadir,
      'Kurang Target': r.gap,
      'Capaian (%)': r.pct,
      Status: getCapaianLevel(r.pct, r.target > 0).label,
    }));
    const wsRecap = XLSX.utils.json_to_sheet(recapRows);
    XLSX.utils.book_append_sheet(wb, wsRecap, 'Rekap Wilayah');

    const detailRows = filteredActivities.map((a, i) => ({
      No: i + 1,
      Tanggal: a.tanggal,
      Kategori: CATEGORY_LABELS[a.kategori],
      Desa: a.desa,
      'Nama Instansi': a.kategori === 'instansi' ? (a.tempatInstansi || '') : '',
      'Nama Sekolah': a.kategori === 'sekolah' ? (a.namaSekolah || '') : '',
      'Alamat Sekolah': a.kategori === 'sekolah' ? (a.alamatSekolah || '') : '',
      'Nama Pondok': a.kategori === 'pondok' ? (a.namaPondok || '') : '',
      'Alamat Pondok': a.kategori === 'pondok' ? (a.alamatPondok || '') : '',
      'Tempat / Lokasi':
        a.kategori === 'instansi'
          ? 'Instansi'
          : a.kategori === 'sekolah'
            ? a.jenjangSekolah || 'Sekolah'
            : a.kategori === 'pondok'
              ? 'Pondok Pesantren'
              : formatActivityLocation(a),
      Sasaran: a.sasaran,
      'Peserta Hadir': a.pesertaHadir,
      'Kehadiran (%)': a.sasaran > 0 ? Math.round((a.pesertaHadir / a.sasaran) * 1000) / 10 : 0,
      'Nama Petugas CKG': a.petugasCkg,
      Catatan: a.catatan || '',
    }));
    const wsDetail = XLSX.utils.json_to_sheet(detailRows);
    XLSX.utils.book_append_sheet(wb, wsDetail, 'Rincian Kegiatan');

    XLSX.writeFile(wb, `Laporan_CKG_Kebonagung_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const exportCsv = () => {
    const rows =
      reportTab === 'rekap'
        ? villageRecap.map((r, i) => ({
            No: i + 1,
            Desa: r.desa,
            Jumlah_Kegiatan: r.kegiatan,
            Target: r.target,
            Sasaran_Kegiatan: r.sasaran,
            Hadir_Masyarakat: r.hadirM,
            Hadir_Instansi: r.hadirI,
            Hadir_Sekolah: r.hadirS,
            Hadir_Pondok: r.hadirP,
            Total_Hadir: r.hadir,
            Persen_Capaian: r.pct,
          }))
        : filteredActivities.map((a, i) => ({
            No: i + 1,
            Tanggal: a.tanggal,
            Kategori: CATEGORY_LABELS[a.kategori],
            Desa: a.desa,
            Nama_Instansi: a.kategori === 'instansi' ? (a.tempatInstansi || '') : '',
            Nama_Sekolah: a.kategori === 'sekolah' ? (a.namaSekolah || '') : '',
            Alamat_Sekolah: a.kategori === 'sekolah' ? (a.alamatSekolah || '') : '',
            Nama_Pondok: a.kategori === 'pondok' ? (a.namaPondok || '') : '',
            Alamat_Pondok: a.kategori === 'pondok' ? (a.alamatPondok || '') : '',
            Tempat_Lokasi:
              a.kategori === 'instansi'
                ? 'Instansi'
                : a.kategori === 'sekolah'
                  ? a.jenjangSekolah || 'Sekolah'
                  : a.kategori === 'pondok'
                    ? 'Pondok Pesantren'
                    : formatActivityLocation(a),
            Sasaran: a.sasaran,
            Peserta_Hadir: a.pesertaHadir,
            Petugas_CKG: a.petugasCkg,
            Catatan: a.catatan || '',
          }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const csv = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Laporan_CKG_${reportTab}_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-5 print-full">
      {/* Formal Kop Surat — visible when printing */}
      <div className="hidden print-only border-b-2 border-black pb-3 mb-4 text-center">
        <p className="text-xs font-semibold tracking-wide uppercase">
          Pemerintah Kabupaten Pacitan · Dinas Kesehatan
        </p>
        <p className="text-lg font-bold">{PUSKESMAS_NAME}</p>
        <p className="text-xs">{PUSKESMAS_ADDRESS}</p>
        <p className="text-sm font-semibold mt-3">
          Laporan Kegiatan & Capaian Cek Kesehatan Gratis (CKG)
        </p>
        <p className="text-xs mt-0.5">
          Kategori: {filterKategori === 'semua' ? 'Semua Kategori' : CATEGORY_LABELS[filterKategori]}
          {' · '}
          Wilayah: {filterDesa === 'semua' ? `Seluruh ${DESA_LIST.length} Desa` : `Desa ${filterDesa}`}
          {startDate || endDate ? ` · Periode: ${startDate || 'Awal'} s.d. ${endDate || 'Sekarang'}` : ''}
        </p>
      </div>

      {/* Header */}
      <div className="no-print flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#14201C] tracking-tight">
            {allowDownload ? 'Laporan & Ekspor' : 'Hasil Capaian CKG'}
          </h1>
          <p className="text-sm text-[#5A6B65] mt-1">
            {allowDownload
              ? 'Rekapitulasi target, capaian per desa, dan rincian pelaksanaan CKG siap cetak atau unduh.'
              : 'Lihat rekapitulasi target, capaian per desa, dan rincian hasil pelaksanaan CKG.'}
          </p>
        </div>

        {allowDownload && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={exportExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F6B5B] hover:bg-[#0B5447] text-white text-xs font-medium whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
              Unduh Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#CFD8D4] bg-white hover:bg-[#F5F7F6] text-[#14201C] text-xs font-medium whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Unduh CSV
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#CFD8D4] bg-white hover:bg-[#F5F7F6] text-[#14201C] text-xs font-medium whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              Cetak / PDF
            </button>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="no-print bg-white border border-[#E2E8E4] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-[#E9EFEC] rounded-lg self-start">
          <button
            type="button"
            onClick={() => setReportTab('rekap')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              reportTab === 'rekap'
                ? 'bg-white text-[#14201C] shadow-xs'
                : 'text-[#52635D] hover:text-[#14201C]'
            }`}
          >
            Rekap Target & Capaian
          </button>
          <button
            type="button"
            onClick={() => setReportTab('rincian')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              reportTab === 'rincian'
                ? 'bg-white text-[#14201C] shadow-xs'
                : 'text-[#52635D] hover:text-[#14201C]'
            }`}
          >
            Rincian Kegiatan
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter kategori laporan"
            value={filterKategori}
            onChange={(e) => setFilterKategori(e.target.value as 'semua' | CkgCategory)}
            className="h-9 px-3 rounded-lg border border-[#CFD8D4] bg-white text-xs text-[#14201C]"
          >
            <option value="semua">Semua Jenis CKG</option>
            <option value="masyarakat">CKG Masyarakat</option>
            <option value="instansi">CKG Instansi</option>
            <option value="sekolah">CKG Sekolah</option>
            <option value="pondok">CKG Pondok</option>
          </select>
          <select
            aria-label="Filter desa laporan"
            value={filterDesa}
            onChange={(e) => setFilterDesa(e.target.value)}
            className="h-9 px-3 rounded-lg border border-[#CFD8D4] bg-white text-xs text-[#14201C]"
          >
            <option value="semua">Semua Desa ({DESA_LIST.length})</option>
            {DESA_LIST.map((d) => (
              <option key={d} value={d}>
                Desa {d}
              </option>
            ))}
          </select>
          <input
            type="date"
            aria-label="Tanggal mulai"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="h-9 px-2.5 rounded-lg border border-[#CFD8D4] text-xs font-mono text-[#14201C]"
          />
          <span className="text-xs text-[#6B7D76]">s.d.</span>
          <input
            type="date"
            aria-label="Tanggal akhir"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="h-9 px-2.5 rounded-lg border border-[#CFD8D4] text-xs font-mono text-[#14201C]"
          />
        </div>
      </div>

      {/* Report Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#E2E8E4] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8E4]">
        <div className="p-4">
          <p className="text-xs text-[#5A6B65]">Total Target</p>
          <p className="text-xl font-mono tabular-nums font-semibold text-[#14201C] mt-1">
            {formatNumber(grandTotals.target)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#5A6B65]">Sasaran Kegiatan</p>
          <p className="text-xl font-mono tabular-nums font-semibold text-[#14201C] mt-1">
            {formatNumber(grandTotals.sasaran)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#5A6B65]">Total Peserta Hadir</p>
          <p className="text-xl font-mono tabular-nums font-semibold text-[#0F6B5B] mt-1">
            {formatNumber(grandTotals.hadir)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-[#5A6B65]">Persentase Capaian</p>
          <p className="text-xl font-mono tabular-nums font-semibold text-[#14201C] mt-1">
            {grandTotals.pct}%
          </p>
        </div>
      </div>

      {/* Report Table */}
      <div className="bg-white border border-[#E2E8E4] rounded-xl overflow-hidden">
        {reportTab === 'rekap' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-[#F8FAF9] border-b border-[#E2E8E4] text-left text-xs font-medium text-[#52635D]">
                  <th className="py-3 pl-4 pr-2">No</th>
                  <th className="py-3 px-3">Wilayah Desa</th>
                  <th className="py-3 px-3 text-right">Keg.</th>
                  <th className="py-3 px-3 text-right">Target</th>
                  <th className="py-3 px-3 text-right">Masyarakat</th>
                  <th className="py-3 px-3 text-right">Instansi</th>
                  <th className="py-3 px-3 text-right">Sekolah</th>
                  <th className="py-3 px-3 text-right">Pondok</th>
                  <th className="py-3 px-3 text-right">Total Hadir</th>
                  <th className="py-3 px-3 text-right">Kurang</th>
                  <th className="py-3 px-3 text-right">Capaian</th>
                  <th className="py-3 pl-3 pr-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F0]">
                {villageRecap.map((r, i) => {
                  const lvl = getCapaianLevel(r.pct, r.target > 0);
                  return (
                    <tr key={r.desa} className="hover:bg-[#F8FAF9]">
                      <td className="py-2.5 pl-4 pr-2 font-mono tabular-nums text-xs text-[#6B7D76]">
                        {i + 1}
                      </td>
                      <td className="py-2.5 px-3 text-xs font-medium text-[#14201C]">{r.desa}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-[#52635D]">
                        {r.kegiatan}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-[#52635D]">
                        {formatNumber(r.target)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-[#52635D]">
                        {formatNumber(r.hadirM)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-[#52635D]">
                        {formatNumber(r.hadirI)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-[#52635D]">
                        {formatNumber(r.hadirS)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-[#52635D]">
                        {formatNumber(r.hadirP)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs font-semibold text-[#14201C]">
                        {formatNumber(r.hadir)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-[#52635D]">
                        {formatNumber(r.gap)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs font-semibold text-[#14201C]">
                        {r.pct}%
                      </td>
                      <td className={`py-2.5 pl-3 pr-4 text-xs font-medium whitespace-nowrap ${lvl.textColor}`}>
                        {lvl.label}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-[#F2F6F4] border-t border-[#CFD8D4] text-xs font-semibold text-[#14201C]">
                  <td colSpan={2} className="py-3 pl-4 pr-3">
                    Jumlah Total
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">{grandTotals.kegiatan}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">{formatNumber(grandTotals.target)}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">{formatNumber(grandTotals.hadirM)}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">{formatNumber(grandTotals.hadirI)}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">{formatNumber(grandTotals.hadirS)}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">{formatNumber(grandTotals.hadirP)}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#0F6B5B]">
                    {formatNumber(grandTotals.hadir)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    {formatNumber(Math.max(0, grandTotals.target - grandTotals.hadir))}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">{grandTotals.pct}%</td>
                  <td className="py-3 pl-3 pr-4">
                    {getCapaianLevel(grandTotals.pct, grandTotals.target > 0).label}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-[#F8FAF9] border-b border-[#E2E8E4] text-left text-xs font-medium text-[#52635D]">
                  <th className="py-3 pl-4 pr-2">No</th>
                  <th className="py-3 px-3">Tanggal</th>
                  <th className="py-3 px-3">Jenis CKG</th>
                  <th className="py-3 px-3">Desa</th>
                  <th className="py-3 px-3">Nama Instansi</th>
                  <th className="py-3 px-3">Nama Sekolah</th>
                  <th className="py-3 px-3">Nama Pondok</th>
                  <th className="py-3 px-3">Tempat / Alamat</th>
                  <th className="py-3 px-3 text-right">Sasaran</th>
                  <th className="py-3 px-3 text-right">Hadir</th>
                  <th className="py-3 pl-3 pr-4">Nama Petugas CKG</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F0]">
                {filteredActivities.map((a, i) => (
                  <tr key={a.id} className="hover:bg-[#F8FAF9] align-top">
                    <td className="py-2.5 pl-4 pr-2 font-mono tabular-nums text-xs text-[#6B7D76]">
                      {i + 1}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-xs whitespace-nowrap text-[#52635D]">
                      {formatDateId(a.tanggal)}
                    </td>
                    <td className="py-2.5 px-3 text-xs whitespace-nowrap text-[#14201C]">
                      {CATEGORY_LABELS[a.kategori]}
                    </td>
                    <td className="py-2.5 px-3 text-xs whitespace-nowrap text-[#14201C]">{a.desa}</td>
                    <td className="py-2.5 px-3 text-xs text-[#14201C]">
                      {a.kategori === 'instansi' ? (
                        <span className="font-semibold text-[#0B5447]">
                          {a.tempatInstansi || '-'}
                        </span>
                      ) : (
                        <span className="text-[#94A8A0]">-</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#14201C]">
                      {a.kategori === 'sekolah' ? (
                        <span className="font-semibold text-[#0B5447]">
                          {a.namaSekolah || '-'}
                        </span>
                      ) : (
                        <span className="text-[#94A8A0]">-</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#14201C]">
                      {a.kategori === 'pondok' ? (
                        <span className="font-semibold text-[#0B5447]">
                          {a.namaPondok || '-'}
                        </span>
                      ) : (
                        <span className="text-[#94A8A0]">-</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[#14201C]">
                      {a.kategori === 'instansi' ? (
                        <p className="font-medium text-[#52635D]">Instansi</p>
                      ) : a.kategori === 'sekolah' ? (
                        <>
                          <p className="font-medium">{a.jenjangSekolah || 'Sekolah'}</p>
                          {a.alamatSekolah && <p className="text-[11px] text-[#64756F]">{a.alamatSekolah}</p>}
                        </>
                      ) : a.kategori === 'pondok' ? (
                        <>
                          <p className="font-medium">Pondok Pesantren</p>
                          {a.alamatPondok && <p className="text-[11px] text-[#64756F]">{a.alamatPondok}</p>}
                        </>
                      ) : (
                        <p className="font-medium">{formatActivityLocation(a)}</p>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-[#52635D]">
                      {formatNumber(a.sasaran)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs font-semibold text-[#14201C]">
                      {formatNumber(a.pesertaHadir)}
                    </td>
                    <td className="py-2.5 pl-3 pr-4 text-xs text-[#3C4F48]">{a.petugasCkg}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Signature block for print */}
      <div className="hidden print-only mt-8 flex justify-end text-xs">
        <div className="text-center w-64">
          <p>Kebonagung, {formatDateId(new Date().toISOString().slice(0, 10))}</p>
          <p className="mt-1">Mengetahui, Kepala {PUSKESMAS_NAME}</p>
          <div className="h-16" />
          <p className="font-semibold underline">___________________________</p>
          <p>NIP. ______________________</p>
        </div>
      </div>
    </div>
  );
}
