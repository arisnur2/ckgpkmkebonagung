import React, { useMemo, useState } from 'react';
import { Pencil, Check, X } from 'lucide-react';
import { api } from '../api/client.ts';
import type { CkgActivity, CkgCategory, PublicUser, VillageTarget } from '../types.ts';
import {
  CATEGORY_LABELS,
  DESA_LIST,
  DESA_MAP_TILES,
  formatActivityLocation,
  formatDateId,
  formatNumber,
  getCapaianLevel,
} from '../data/kebonagung.ts';

interface MapViewProps {
  activities: CkgActivity[];
  targets: VillageTarget[];
  currentUser: PublicUser;
  onTargetsChanged: () => Promise<void>;
}

export function MapView({
  activities,
  targets,
  currentUser,
  onTargetsChanged,
}: MapViewProps) {
  const [filterKategori, setFilterKategori] = useState<'semua' | CkgCategory>('semua');
  const [selectedDesa, setSelectedDesa] = useState<string>('Kebonagung');

  const [editingTarget, setEditingTarget] = useState(false);
  const [tMasy, setTMasy] = useState('');
  const [tInst, setTInst] = useState('');
  const [tSek, setTSek] = useState('');
  const [tPondok, setTPondok] = useState('');
  const [savingTarget, setSavingTarget] = useState(false);
  const [targetError, setTargetError] = useState<string | null>(null);

  const villageMetrics = useMemo(() => {
    return DESA_MAP_TILES.map((tile) => {
      const targetObj = targets.find((t) => t.desa === tile.desa);
      const tMasyarakat = targetObj?.targetMasyarakat || 0;
      const tInstansi = targetObj?.targetInstansi || 0;
      const tSekolah = targetObj?.targetSekolah || 0;
      const tPondokVal = targetObj?.targetPondok || 0;

      const target =
        filterKategori === 'masyarakat'
          ? tMasyarakat
          : filterKategori === 'instansi'
            ? tInstansi
            : filterKategori === 'sekolah'
              ? tSekolah
              : filterKategori === 'pondok'
                ? tPondokVal
                : tMasyarakat + tInstansi + tSekolah + tPondokVal;

      const dActs = activities.filter((a) => a.desa === tile.desa);
      const filteredActs =
        filterKategori === 'semua'
          ? dActs
          : dActs.filter((a) => a.kategori === filterKategori);

      const hadir = filteredActs.reduce((s, a) => s + a.pesertaHadir, 0);
      const sasaran = filteredActs.reduce((s, a) => s + a.sasaran, 0);
      const pct = target > 0 ? Math.round((hadir / target) * 1000) / 10 : 0;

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

      return {
        ...tile,
        target,
        tMasyarakat,
        tInstansi,
        tSekolah,
        tPondok: tPondokVal,
        hadir,
        sasaran,
        pct,
        gap: Math.max(0, target - hadir),
        kegiatanCount: filteredActs.length,
        filteredActs,
        hadirM,
        hadirI,
        hadirS,
        hadirP,
      };
    });
  }, [activities, targets, filterKategori]);

  const activeVillage =
    villageMetrics.find((v) => v.desa === selectedDesa) || villageMetrics[0];

  const openEditTarget = () => {
    setTMasy(String(activeVillage.tMasyarakat));
    setTInst(String(activeVillage.tInstansi));
    setTSek(String(activeVillage.tSekolah));
    setTPondok(String(activeVillage.tPondok));
    setTargetError(null);
    setEditingTarget(true);
  };

  const handleSaveTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    setTargetError(null);
    setSavingTarget(true);
    try {
      await api.updateTarget(activeVillage.desa, {
        targetMasyarakat: Math.max(0, Math.round(Number(tMasy) || 0)),
        targetInstansi: Math.max(0, Math.round(Number(tInst) || 0)),
        targetSekolah: Math.max(0, Math.round(Number(tSek) || 0)),
        targetPondok: Math.max(0, Math.round(Number(tPondok) || 0)),
      });
      await onTargetsChanged();
      setEditingTarget(false);
    } catch (err) {
      setTargetError(err instanceof Error ? err.message : 'Gagal menyimpan target desa.');
    } finally {
      setSavingTarget(false);
    }
  };

  // Larger, richer 4x3 SVG tile map geometry for 12 official villages
  const tileW = 148;
  const tileH = 104;
  const gap = 12;
  const padX = 18;
  const padY = 30;
  const svgW = padX * 2 + tileW * 4 + gap * 3;
  const svgH = padY * 2 + tileH * 3 + gap * 2 + 10;

  const totalTercapai = villageMetrics.filter((v) => v.target > 0 && v.pct >= 80).length;
  const totalBerjalan = villageMetrics.filter((v) => v.target > 0 && v.pct >= 50 && v.pct < 80).length;
  const totalRendah = villageMetrics.filter((v) => v.target > 0 && v.pct > 0 && v.pct < 50).length;
  const totalBelum = villageMetrics.filter((v) => v.hadir === 0).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#12211C] tracking-tight">
            Pemetaan Wilayah {DESA_LIST.length} Desa
          </h1>
          <p className="text-sm text-[#52675F] mt-1">
            Peta capaian dan target CKG pada {DESA_LIST.length} desa wilayah kerja resmi UPT Puskesmas Kebonagung, Pacitan.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#E5ECE9] rounded-lg self-start sm:self-auto">
          {(
            [
              { id: 'semua', label: 'Semua' },
              { id: 'masyarakat', label: 'Masyarakat' },
              { id: 'instansi', label: 'Instansi' },
              { id: 'sekolah', label: 'Sekolah' },
              { id: 'pondok', label: 'Pondok' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setFilterKategori(tab.id);
                setEditingTarget(false);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                filterKategori === tab.id
                  ? 'bg-white text-[#12211C] shadow-xs'
                  : 'text-[#4C6159] hover:text-[#12211C]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Map + Detail Inspector Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Stylized 4x3 Choropleth Map */}
        <div className="xl:col-span-7 bg-white border border-[#DFE6E2] rounded-xl p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-base font-semibold text-[#12211C]">
                Peta Capaian UPT Puskesmas Kebonagung ({DESA_LIST.length} Desa)
              </h2>
              <p className="text-xs text-[#61756E]">
                Klik kartu desa untuk melihat rincian capaian per kategori dan mengatur target
              </p>
            </div>
          </div>

          <div className="w-full overflow-x-auto flex-1 flex flex-col items-center justify-center py-2">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full max-w-[680px] h-auto select-none"
              role="img"
              aria-label="Peta capaian CKG 12 desa wilayah kerja UPT Puskesmas Kebonagung Pacitan"
            >
              <text
                x={svgW / 2}
                y={16}
                textAnchor="middle"
                className="fill-[#647871] text-[10.5px] font-medium"
              >
                Utara · Wilayah Puskesmas Ketrowonojoyo / Arjosari
              </text>

              {villageMetrics.map((v) => {
                const x = padX + v.col * (tileW + gap);
                const y = padY + v.row * (tileH + gap);
                const isSelected = v.desa === selectedDesa;
                const lvl = getCapaianLevel(v.pct, v.target > 0);
                const isDarkFill = v.pct > 0 && v.target > 0;
                const barW = tileW - 24;
                const fillBarW = Math.max(0, Math.min(barW, (barW * Math.min(100, v.pct)) / 100));

                return (
                  <g
                    key={v.desa}
                    onClick={() => {
                      setSelectedDesa(v.desa);
                      setEditingTarget(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedDesa(v.desa);
                        setEditingTarget(false);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    aria-label={`Desa ${v.desa}: capaian ${v.pct} persen (${lvl.label})`}
                    className="cursor-pointer focus:outline-none transition-opacity hover:opacity-95"
                  >
                    <rect
                      x={x}
                      y={y}
                      width={tileW}
                      height={tileH}
                      rx={12}
                      fill={lvl.fillHex}
                      stroke={isSelected ? '#0A352D' : lvl.strokeHex}
                      strokeWidth={isSelected ? 3 : 1.2}
                    />
                    <text
                      x={x + 12}
                      y={y + 22}
                      className="text-[12.5px] font-semibold"
                      fill={isDarkFill ? '#FFFFFF' : '#12211C'}
                    >
                      {v.desa}
                    </text>
                    <text
                      x={x + 12}
                      y={y + 52}
                      className="text-[22px] font-semibold font-mono"
                      fill={isDarkFill ? '#FFFFFF' : '#263832'}
                    >
                      {v.pct}%
                    </text>
                    {/* Embedded micro progress bar */}
                    <rect
                      x={x + 12}
                      y={y + 64}
                      width={barW}
                      height={5}
                      rx={2.5}
                      fill={isDarkFill ? 'rgba(255,255,255,0.28)' : 'rgba(18,33,28,0.12)'}
                    />
                    <rect
                      x={x + 12}
                      y={y + 64}
                      width={fillBarW}
                      height={5}
                      rx={2.5}
                      fill={isDarkFill ? '#FFFFFF' : '#0F6B5B'}
                    />
                    <text
                      x={x + 12}
                      y={y + 88}
                      className="text-[10.5px] font-mono"
                      fill={isDarkFill ? 'rgba(255,255,255,0.9)' : '#52675F'}
                    >
                      {formatNumber(v.hadir)} / {formatNumber(v.target)}
                    </text>
                    <text
                      x={x + tileW - 12}
                      y={y + 88}
                      textAnchor="end"
                      className="text-[10px] font-medium"
                      fill={isDarkFill ? 'rgba(255,255,255,0.82)' : '#647871'}
                    >
                      {v.kegiatanCount} keg
                    </text>
                  </g>
                );
              })}

              <text
                x={svgW / 2}
                y={svgH - 4}
                textAnchor="middle"
                className="fill-[#647871] text-[10.5px] font-medium"
              >
                Selatan · Perbukitan & Koridor Pacitan Selatan
              </text>
            </svg>
          </div>

          <div className="mt-4 pt-3 border-t border-[#E9EFEC] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#364A42]">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-sm bg-[#0F766E] inline-block" aria-hidden="true" />
              <span>Tercapai ≥80% ({totalTercapai})</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-sm bg-[#D97706] inline-block" aria-hidden="true" />
              <span>Berjalan 50–79% ({totalBerjalan})</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-sm bg-[#BE123C] inline-block" aria-hidden="true" />
              <span>Perlu Ditingkatkan &lt;50% ({totalRendah})</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-sm bg-[#E8EEEC] border border-[#C4D0CB] inline-block" aria-hidden="true" />
              <span>Belum Ada ({totalBelum})</span>
            </div>
          </div>
        </div>

        {/* Selected Village Detail Inspector */}
        <div className="xl:col-span-5 bg-white border border-[#DFE6E2] rounded-xl p-5 flex flex-col">
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#E6ECE9]">
            <div>
              <p className="text-xs text-[#61756E]">Zona {activeVillage.zona} · UPT Puskesmas Kebonagung</p>
              <h2 className="text-xl font-semibold text-[#12211C] mt-0.5">
                Desa {activeVillage.desa}
              </h2>
              <p className="text-xs text-[#52675F] mt-1">
                Status:{' '}
                <strong className={getCapaianLevel(activeVillage.pct, activeVillage.target > 0).textColor}>
                  {getCapaianLevel(activeVillage.pct, activeVillage.target > 0).label}
                </strong>
                <span className="mx-1.5" aria-hidden="true">·</span>
                {activeVillage.kegiatanCount} kegiatan
              </p>
            </div>
            {currentUser.role === 'admin' && !editingTarget && (
              <button
                type="button"
                onClick={openEditTarget}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CFD8D4] hover:bg-[#F5F7F6] text-xs font-medium text-[#12211C] whitespace-nowrap cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                Atur Target
              </button>
            )}
          </div>

          {editingTarget ? (
            <form onSubmit={handleSaveTarget} className="py-4 border-b border-[#E6ECE9] space-y-3">
              <p className="text-xs font-semibold text-[#12211C]">
                Ubah Target Tahunan Desa {activeVillage.desa}
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#52675F] mb-1">Masyarakat</label>
                  <input
                    type="number"
                    min={0}
                    value={tMasy}
                    onChange={(e) => setTMasy(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#CFD8D4] text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#52675F] mb-1">Instansi</label>
                  <input
                    type="number"
                    min={0}
                    value={tInst}
                    onChange={(e) => setTInst(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#CFD8D4] text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#52675F] mb-1">Sekolah</label>
                  <input
                    type="number"
                    min={0}
                    value={tSek}
                    onChange={(e) => setTSek(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#CFD8D4] text-xs font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#52675F] mb-1">Pondok</label>
                  <input
                    type="number"
                    min={0}
                    value={tPondok}
                    onChange={(e) => setTPondok(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#CFD8D4] text-xs font-mono tabular-nums"
                  />
                </div>
              </div>
              {targetError && <p className="text-xs text-rose-700">{targetError}</p>}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingTarget(false)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#CFD8D4] text-xs font-medium text-[#3C4F48] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingTarget}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0F6B5B] text-white text-xs font-medium cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  {savingTarget ? 'Menyimpan...' : 'Simpan Target'}
                </button>
              </div>
            </form>
          ) : (
            <div className="py-4 border-b border-[#E6ECE9] grid grid-cols-3 gap-3">
              <div>
                <p className="text-[11px] text-[#61756E]">Target</p>
                <p className="text-lg font-mono tabular-nums font-semibold text-[#12211C] mt-0.5">
                  {formatNumber(activeVillage.target)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#61756E]">Peserta Hadir</p>
                <p className="text-lg font-mono tabular-nums font-semibold text-[#0F6B5B] mt-0.5">
                  {formatNumber(activeVillage.hadir)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#61756E]">Kurang Target</p>
                <p className="text-lg font-mono tabular-nums font-semibold text-[#12211C] mt-0.5">
                  {formatNumber(activeVillage.gap)}
                </p>
              </div>
            </div>
          )}

          <div className="py-4 border-b border-[#E6ECE9] space-y-3">
            <p className="text-xs font-medium text-[#52675F]">Rincian Capaian per Jenis CKG</p>
            {(
              [
                {
                  label: 'CKG Masyarakat',
                  hadir: activeVillage.hadirM,
                  target: activeVillage.tMasyarakat,
                },
                {
                  label: 'CKG Instansi',
                  hadir: activeVillage.hadirI,
                  target: activeVillage.tInstansi,
                },
                {
                  label: 'CKG Sekolah',
                  hadir: activeVillage.hadirS,
                  target: activeVillage.tSekolah,
                },
                {
                  label: 'CKG Pondok',
                  hadir: activeVillage.hadirP,
                  target: activeVillage.tPondok,
                },
              ] as const
            ).map((row) => {
              const p = row.target > 0 ? Math.min(100, Math.round((row.hadir / row.target) * 100)) : 0;
              return (
                <div key={row.label}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-[#364A42]">{row.label}</span>
                    <span className="font-mono tabular-nums text-[#12211C]">
                      {formatNumber(row.hadir)} / {formatNumber(row.target)} ({p}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#EDF2F0] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0F6B5B] transition-all duration-300"
                      style={{ width: `${p}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-4 flex-1 flex flex-col">
            <p className="text-xs font-medium text-[#52675F] mb-2">
              Riwayat Kegiatan di Desa {activeVillage.desa}
            </p>
            {activeVillage.filteredActs.length === 0 ? (
              <p className="text-xs text-[#6B7D76] py-6 text-center">
                Belum ada catatan kegiatan pada kategori ini di Desa {activeVillage.desa}.
              </p>
            ) : (
              <div className="divide-y divide-[#EEF2F0] max-h-[220px] overflow-y-auto pr-1">
                {activeVillage.filteredActs.map((act) => (
                  <div key={act.id} className="py-2.5 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="font-medium text-[#12211C] truncate">
                        {formatActivityLocation(act)}
                      </span>
                      <span className="font-mono tabular-nums text-[#52675F] shrink-0">
                        {formatDateId(act.tanggal)}
                      </span>
                    </div>
                    <p className="text-[#61756E] mt-0.5">
                      {CATEGORY_LABELS[act.kategori]}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      Hadir {formatNumber(act.pesertaHadir)} / {formatNumber(act.sasaran)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Complete 12-Village Table */}
      <div className="bg-white border border-[#DFE6E2] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#DFE6E2]">
          <h2 className="text-base font-semibold text-[#12211C]">
            Tabel Target & Capaian Wilayah Kerja ({DESA_LIST.length} Desa)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#F8FAF9] border-b border-[#DFE6E2] text-left text-xs font-medium text-[#52675F]">
                <th className="py-2.5 pl-5 pr-3">No</th>
                <th className="py-2.5 px-3">Desa</th>
                <th className="py-2.5 px-3">Zona</th>
                <th className="py-2.5 px-3 text-right">Target</th>
                <th className="py-2.5 px-3 text-right">Sasaran Keg.</th>
                <th className="py-2.5 px-3 text-right">Hadir</th>
                <th className="py-2.5 px-3 text-right">Kurang</th>
                <th className="py-2.5 px-3 text-right">Capaian</th>
                <th className="py-2.5 pl-3 pr-5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F0]">
              {[...villageMetrics]
                .sort((a, b) => b.pct - a.pct || a.desa.localeCompare(b.desa))
                .map((v, idx) => {
                  const lvl = getCapaianLevel(v.pct, v.target > 0);
                  return (
                    <tr
                      key={v.desa}
                      onClick={() => setSelectedDesa(v.desa)}
                      className={`cursor-pointer transition-colors ${
                        v.desa === selectedDesa ? 'bg-[#ECF5F2]/65' : 'hover:bg-[#F7FAF8]'
                      }`}
                    >
                      <td className="py-2.5 pl-5 pr-3 font-mono tabular-nums text-xs text-[#6B7D76]">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 text-xs font-semibold text-[#12211C]">{v.desa}</td>
                      <td className="py-2.5 px-3 text-xs text-[#52675F]">{v.zona}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-[#52675F]">
                        {formatNumber(v.target)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-[#52675F]">
                        {formatNumber(v.sasaran)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs font-semibold text-[#0F6B5B]">
                        {formatNumber(v.hadir)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-[#52675F]">
                        {formatNumber(v.gap)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs font-semibold text-[#12211C]">
                        {v.pct}%
                      </td>
                      <td className={`py-2.5 pl-3 pr-5 text-xs font-medium whitespace-nowrap ${lvl.textColor}`}>
                        {lvl.label}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
