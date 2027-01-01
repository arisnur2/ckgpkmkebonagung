import React, { useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
  Legend,
} from 'recharts';
import {
  ArrowRight,
  Plus,
  Users,
  Target,
  ClipboardCheck,
  CalendarDays,
} from 'lucide-react';
import type { AppTab, CkgActivity, CkgAgenda, PublicUser, VillageTarget } from '../types.ts';
import {
  CATEGORY_LABELS,
  DESA_LIST,
  canManageScheduleAndEntries,
  formatActivityLocation,
  formatDateId,
  formatNumber,
  getCapaianLevel,
} from '../data/kebonagung.ts';

interface DashboardViewProps {
  activities: CkgActivity[];
  agendas: CkgAgenda[];
  targets: VillageTarget[];
  currentUser: PublicUser;
  onNavigate: (tab: AppTab) => void;
  onQuickAddActivity: () => void;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function DashboardView({
  activities,
  agendas,
  targets,
  currentUser,
  onNavigate,
  onQuickAddActivity,
}: DashboardViewProps) {
  const stats = useMemo(() => {
    const totalTarget = targets.reduce(
      (sum, t) => sum + t.targetMasyarakat + t.targetInstansi + t.targetSekolah + t.targetPondok,
      0,
    );
    const totalSasaranKegiatan = activities.reduce((sum, a) => sum + a.sasaran, 0);
    const totalHadir = activities.reduce((sum, a) => sum + a.pesertaHadir, 0);
    const pctVsTarget = totalTarget > 0 ? Math.round((totalHadir / totalTarget) * 1000) / 10 : 0;
    const pctVsSasaran =
      totalSasaranKegiatan > 0 ? Math.round((totalHadir / totalSasaranKegiatan) * 1000) / 10 : 0;

    const byCategory = (['masyarakat', 'instansi', 'sekolah', 'pondok'] as const).map((kat) => {
      const katActs = activities.filter((a) => a.kategori === kat);
      const hadir = katActs.reduce((s, a) => s + a.pesertaHadir, 0);
      const sasaran = katActs.reduce((s, a) => s + a.sasaran, 0);
      const target = targets.reduce((s, t) => {
        if (kat === 'masyarakat') return s + t.targetMasyarakat;
        if (kat === 'instansi') return s + t.targetInstansi;
        if (kat === 'sekolah') return s + t.targetSekolah;
        return s + t.targetPondok;
      }, 0);
      return {
        key: kat,
        name: CATEGORY_LABELS[kat],
        target,
        sasaran,
        hadir,
        kegiatan: katActs.length,
        pct: target > 0 ? Math.round((hadir / target) * 1000) / 10 : 0,
      };
    });

    const monthlyMap = new Map<string, { label: string; sasaran: number; hadir: number }>();
    for (let m = 0; m < 12; m++) {
      const key = String(m + 1).padStart(2, '0');
      monthlyMap.set(key, { label: MONTH_SHORT[m], sasaran: 0, hadir: 0 });
    }
    activities.forEach((a) => {
      const m = a.tanggal.slice(5, 7);
      const entry = monthlyMap.get(m);
      if (entry) {
        entry.sasaran += a.sasaran;
        entry.hadir += a.pesertaHadir;
      }
    });
    const monthlySeries = Array.from(monthlyMap.values()).filter(
      (x, idx) => x.sasaran > 0 || x.hadir > 0 || idx <= 5,
    );

    const villageSummary = DESA_LIST.map((desa) => {
      const t = targets.find((v) => v.desa === desa);
      const target = t
        ? t.targetMasyarakat + t.targetInstansi + t.targetSekolah + t.targetPondok
        : 0;
      const dActs = activities.filter((a) => a.desa === desa);
      const hadir = dActs.reduce((s, a) => s + a.pesertaHadir, 0);
      const pct = target > 0 ? Math.round((hadir / target) * 1000) / 10 : 0;
      return { desa, target, hadir, pct, kegiatan: dActs.length };
    });

    const desaActiveCount = villageSummary.filter((v) => v.kegiatan > 0).length;
    const priorityDesa = [...villageSummary]
      .sort((a, b) => a.pct - b.pct || b.target - a.target)
      .slice(0, 5);

    const upcomingAgendas = agendas
      .filter((ag) => ag.status === 'Terjadwal' || ag.status === 'Berlangsung')
      .sort((a, b) => a.tanggal.localeCompare(b.tanggal))
      .slice(0, 5);

    return {
      totalTarget,
      totalSasaranKegiatan,
      totalHadir,
      pctVsTarget,
      pctVsSasaran,
      byCategory,
      monthlySeries,
      desaActiveCount,
      priorityDesa,
      upcomingAgendas,
    };
  }, [activities, agendas, targets]);

  const recentActivities = activities.slice(0, 6);
  const clampedPct = Math.min(100, stats.pctVsTarget);

  return (
    <div className="space-y-6">
      {/* Rich Emerald Overview Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0A352D] via-[#0E5749] to-[#136F5E] text-white p-6 sm:p-7">
        {/* Subtle geometric contour graphic */}
        <svg
          viewBox="0 0 360 220"
          className="absolute right-0 top-0 h-full w-auto opacity-15 pointer-events-none hidden sm:block"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="290" cy="40" r="110" stroke="white" strokeWidth="1.2" />
          <circle cx="290" cy="40" r="165" stroke="white" strokeWidth="1" />
          <circle cx="290" cy="40" r="220" stroke="white" strokeWidth="0.8" />
        </svg>

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-xl">
            <p className="text-xs font-medium text-[#AEE3D5]">
              Selamat datang, {currentUser.nama}
            </p>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight mt-1 [text-wrap:balance]">
              Capaian CKG Puskesmas Kebonagung
            </h1>
            <p className="text-sm text-white/80 mt-1.5 leading-relaxed">
              Pantau target tahunan, realisasi peserta hadir, dan sebaran layanan di {DESA_LIST.length} desa wilayah kerja Kecamatan Kebonagung, Pacitan.
            </p>

            {/* Overall Target Progress Bar */}
            <div className="mt-5 max-w-md">
              <div className="flex items-baseline justify-between text-xs mb-1.5">
                <span className="text-[#C8EAE1]">Progres Total Wilayah ({DESA_LIST.length} Desa)</span>
                <span className="font-mono tabular-nums font-semibold text-white">
                  {formatNumber(stats.totalHadir)} / {formatNumber(stats.totalTarget)} ({stats.pctVsTarget}%)
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-white/18 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#6FE3C4] transition-all duration-300"
                  style={{ width: `${clampedPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('pemetaan')}
              className="px-4 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-white text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
            >
              Lihat Peta 12 Desa
            </button>
            <button
              type="button"
              onClick={onQuickAddActivity}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-[#0A352D] hover:bg-[#ECF5F2] text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Catat Kegiatan
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DFE6E2] rounded-xl p-5 hover:border-[#BBD0C8] transition-colors">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium text-[#52675F]">Total Peserta Hadir</p>
            <span className="w-8 h-8 rounded-lg bg-[#EAF5F1] text-[#0F6B5B] flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-semibold font-mono tabular-nums text-[#12211C]">
            {formatNumber(stats.totalHadir)}
          </p>
          <p className="mt-1.5 text-xs text-[#61756E] tabular-nums">
            {stats.pctVsSasaran}% dari {formatNumber(stats.totalSasaranKegiatan)} sasaran kegiatan
          </p>
        </div>

        <div className="bg-white border border-[#DFE6E2] rounded-xl p-5 hover:border-[#BBD0C8] transition-colors">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium text-[#52675F]">Target Tahunan</p>
            <span className="w-8 h-8 rounded-lg bg-[#ECF4F8] text-[#0E5D7A] flex items-center justify-center shrink-0">
              <Target className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-semibold font-mono tabular-nums text-[#12211C]">
            {formatNumber(stats.totalTarget)}
          </p>
          <p className="mt-1.5 text-xs text-[#0F6B5B] font-medium tabular-nums">
            Capaian {stats.pctVsTarget}% · {DESA_LIST.length} Desa
          </p>
        </div>

        <div className="bg-white border border-[#DFE6E2] rounded-xl p-5 hover:border-[#BBD0C8] transition-colors">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium text-[#52675F]">Kegiatan Tercatat</p>
            <span className="w-8 h-8 rounded-lg bg-[#F5F1E8] text-[#A16207] flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-semibold font-mono tabular-nums text-[#12211C]">
            {formatNumber(activities.length)}
          </p>
          <p className="mt-1.5 text-xs text-[#61756E] tabular-nums">
            {stats.desaActiveCount} dari {DESA_LIST.length} desa telah terlaksana
          </p>
        </div>

        <div className="bg-white border border-[#DFE6E2] rounded-xl p-5 hover:border-[#BBD0C8] transition-colors">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium text-[#52675F]">Agenda Terjadwal</p>
            <span className="w-8 h-8 rounded-lg bg-[#F1EFF8] text-[#4C3D99] flex items-center justify-center shrink-0">
              <CalendarDays className="w-4 h-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-semibold font-mono tabular-nums text-[#12211C]">
            {formatNumber(stats.upcomingAgendas.length)}
          </p>
          <p className="mt-1.5 text-xs text-[#61756E]">
            {stats.upcomingAgendas[0]
              ? `Terdekat: ${formatDateId(stats.upcomingAgendas[0].tanggal)}`
              : 'Belum ada jadwal aktif'}
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-7 bg-white border border-[#DFE6E2] rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#12211C]">
                Tren Sasaran & Peserta Hadir
              </h2>
              <p className="text-xs text-[#61756E] mt-0.5">
                Perbandingan akumulasi per bulan tahun berjalan
              </p>
            </div>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats.monthlySeries} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="hadirGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0F6B5B" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#0F6B5B" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E9EFEC" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#52675F', fontSize: 12 }}
                  axisLine={{ stroke: '#DCE4E0' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#52675F', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: '1px solid #DCE4E0',
                    boxShadow: '0 8px 20px rgba(10,53,45,0.08)',
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area
                  type="monotone"
                  dataKey="sasaran"
                  name="Sasaran Kegiatan"
                  stroke="#94A8A0"
                  strokeWidth={2}
                  fill="#F1F5F3"
                />
                <Area
                  type="monotone"
                  dataKey="hadir"
                  name="Peserta Hadir"
                  stroke="#0F6B5B"
                  strokeWidth={2.5}
                  fill="url(#hadirGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-5 bg-white border border-[#DFE6E2] rounded-xl p-5 flex flex-col">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#12211C]">
              Target vs Capaian per Jenis CKG
            </h2>
            <p className="text-xs text-[#61756E] mt-0.5">
              Akumulasi seluruh {DESA_LIST.length} desa wilayah kerja
            </p>
          </div>
          <div className="h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stats.byCategory}
                margin={{ top: 4, right: 8, left: -12, bottom: 0 }}
                barGap={6}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E9EFEC" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#52675F', fontSize: 11 }}
                  axisLine={{ stroke: '#DCE4E0' }}
                  tickLine={false}
                />
                <YAxis tick={{ fill: '#52675F', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: '1px solid #DCE4E0',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="target" name="Target" fill="#CFDAD5" radius={[5, 5, 0, 0]} />
                <Bar dataKey="hadir" name="Peserta Hadir" fill="#0F6B5B" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 pt-3 border-t border-[#E9EFEC] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            {stats.byCategory.map((c) => (
              <div key={c.key}>
                <p className="text-[#52675F] truncate">{c.name.replace('CKG ', '')}</p>
                <p className="font-mono tabular-nums font-semibold text-[#12211C] text-sm mt-0.5">
                  {c.pct}%
                </p>
                <p className="text-[11px] text-[#6E827A] tabular-nums">
                  {c.kegiatan} keg. · {formatNumber(c.hadir)} org
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Split: Desa Prioritas & Agenda Terdekat */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-7 bg-white border border-[#DFE6E2] rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#12211C]">
                Wilayah Prioritas Percepatan
              </h2>
              <p className="text-xs text-[#61756E] mt-0.5">
                Desa dengan persentase capaian terendah dari {DESA_LIST.length} desa binaan
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('pemetaan')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F6B5B] hover:text-[#0B5447] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Buka Peta
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-3.5">
            {stats.priorityDesa.map((v) => {
              const lvl = getCapaianLevel(v.pct, v.target > 0);
              return (
                <div key={v.desa} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-semibold text-[#12211C]">{v.desa}</span>
                      <span className={`font-medium ${lvl.textColor}`}>{lvl.label}</span>
                    </div>
                    <span className="font-mono tabular-nums text-[#4C6159] shrink-0">
                      {formatNumber(v.hadir)} / {formatNumber(v.target)}{' '}
                      <strong className="text-[#12211C]">({v.pct}%)</strong>
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#EDF2F0] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, v.pct)}%`,
                        backgroundColor: lvl.barHex,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="xl:col-span-5 bg-white border border-[#DFE6E2] rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#12211C]">Agenda CKG Terdekat</h2>
              <p className="text-xs text-[#61756E] mt-0.5">Jadwal pelaksanaan berikutnya</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('agenda')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F6B5B] hover:text-[#0B5447] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {canManageScheduleAndEntries(currentUser.role) ? 'Kelola Jadwal' : 'Lihat Jadwal'}
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {stats.upcomingAgendas.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
              <p className="text-sm text-[#52675F]">Belum ada agenda terjadwal.</p>
              {canManageScheduleAndEntries(currentUser.role) && (
                <button
                  type="button"
                  onClick={() => onNavigate('agenda')}
                  className="mt-3 text-xs font-semibold text-[#0F6B5B] hover:underline cursor-pointer"
                >
                  Buat atau unggah jadwal CKG
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {stats.upcomingAgendas.map((ag) => (
                <div
                  key={ag.id}
                  className="p-3 rounded-xl bg-[#F6F9F7] border border-[#E6ECE9] flex items-start gap-3"
                >
                  <div className="w-12 shrink-0 text-center rounded-lg bg-white border border-[#DCE4E0] py-1.5">
                    <p className="text-xs font-mono font-bold text-[#0F6B5B] leading-none">
                      {formatDateId(ag.tanggal).split(' ')[0]}
                    </p>
                    <p className="text-[10px] font-medium text-[#52675F] mt-0.5">
                      {formatDateId(ag.tanggal).split(' ')[1]}
                    </p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#12211C] truncate">{ag.judul}</p>
                    <p className="mt-0.5 text-[11px] text-[#5E726A] truncate">
                      {CATEGORY_LABELS[ag.kategori]} · Desa {ag.desa} · {ag.waktuMulai}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Activities */}
      <div className="bg-white border border-[#DFE6E2] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E6ECE9] flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#12211C]">Kegiatan Terbaru</h2>
            <p className="text-xs text-[#61756E] mt-0.5">
              Enam entri kegiatan CKG terakhir yang tercatat
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('kegiatan')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F6B5B] hover:text-[#0B5447] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Semua Kegiatan
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        {recentActivities.length === 0 ? (
          <p className="text-sm text-[#52675F] py-8 text-center">
            Belum ada kegiatan tercatat. Klik tombol Catat Kegiatan untuk mulai mengisi data.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-[#F8FAF9] border-b border-[#E6ECE9] text-left text-xs font-medium text-[#52675F]">
                  <th className="py-2.5 pl-5 pr-3">Tanggal</th>
                  <th className="py-2.5 px-3">Kategori</th>
                  <th className="py-2.5 px-3">Desa</th>
                  <th className="py-2.5 px-3">Tempat / Sekolah / Pondok</th>
                  <th className="py-2.5 px-3 text-right">Sasaran</th>
                  <th className="py-2.5 px-3 text-right">Hadir</th>
                  <th className="py-2.5 pl-3 pr-5">Petugas CKG</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F0]">
                {recentActivities.map((act) => (
                  <tr key={act.id} className="hover:bg-[#F7FAF8] transition-colors">
                    <td className="py-3 pl-5 pr-3 font-mono tabular-nums text-xs text-[#4C6159] whitespace-nowrap">
                      {formatDateId(act.tanggal)}
                    </td>
                    <td className="py-3 px-3 text-xs font-medium text-[#12211C] whitespace-nowrap">
                      {CATEGORY_LABELS[act.kategori]}
                    </td>
                    <td className="py-3 px-3 text-xs text-[#12211C] whitespace-nowrap">{act.desa}</td>
                    <td className="py-3 px-3 text-xs text-[#364A42] max-w-[260px] truncate">
                      {formatActivityLocation(act)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-[#52675F]">
                      {formatNumber(act.sasaran)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-xs font-semibold text-[#0F6B5B]">
                      {formatNumber(act.pesertaHadir)}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-xs text-[#5E726A] max-w-[240px] truncate">
                      {act.petugasCkg}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
