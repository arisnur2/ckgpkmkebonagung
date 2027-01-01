import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, User, ArrowRight } from 'lucide-react';
import { api } from '../api/client.ts';
import type { PublicSummary, PublicUser } from '../types.ts';
import { PUSKESMAS_ADDRESS, PUSKESMAS_NAME, formatNumber } from '../data/kebonagung.ts';

interface LoginViewProps {
  onSuccess: (user: PublicUser) => void;
}

export function LoginView({ onSuccess }: LoginViewProps) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [summary, setSummary] = useState<PublicSummary | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getPublicSummary()
      .then((data) => {
        if (active) setSummary(data);
      })
      .catch(() => {
        // Silent fallback if summary endpoint is temporarily unavailable
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!identifier.trim() || !password) {
      setError('Masukkan User ID / Email dan Password terlebih dahulu.');
      return;
    }
    setLoading(true);
    try {
      const { user } = await api.login(identifier.trim(), password);
      onSuccess(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk. Periksa kembali akun Anda.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#F5F7F6] flex flex-col lg:flex-row items-stretch">
      {/* Left photographic editorial panel + Live Capaian CKG */}
      <div className="relative lg:w-[54%] xl:w-[56%] min-h-[340px] lg:min-h-screen overflow-hidden bg-[#0B3B32] flex flex-col justify-between">
        {!imgFailed ? (
          <img
            src="/src/assets/images/puskesmas_kebonagung_hero_1798795090492.jpg"
            alt="Gedung UPT Puskesmas Kebonagung di perbukitan hijau Pacitan"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#062F28] via-[#0B5447] to-[#16806D]" />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#051F1A]/95 via-[#062620]/72 to-[#06211C]/42"
          aria-hidden="true"
        />

        <div className="relative z-10 p-6 sm:p-10 lg:px-12 lg:pt-10 lg:pb-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white/15 backdrop-blur-sm border border-white/25 flex items-center justify-center shrink-0">
              <svg
                viewBox="0 0 24 24"
                className="w-6 h-6 text-white"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 5v14M5 12h14" />
                <rect x="3" y="3" width="18" height="18" rx="4" strokeWidth="1.6" />
              </svg>
            </div>
            <div className="text-white">
              <p className="text-sm font-semibold tracking-tight leading-tight font-display">
                {PUSKESMAS_NAME}
              </p>
              <p className="text-xs text-white/75 leading-tight mt-0.5">
                Kabupaten Pacitan · Jawa Timur
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 p-6 sm:p-10 lg:px-12 lg:py-8 space-y-6 max-w-2xl">
          <div>
            <h1 className="text-2xl sm:text-4xl font-semibold text-white tracking-tight leading-tight [text-wrap:balance]">
              Sistem Pencatatan Kegiatan Cek Kesehatan Gratis
            </h1>
            <p className="mt-2.5 text-sm sm:text-[15px] text-white/85 leading-relaxed">
              Pendataan terpadu CKG Masyarakat, Instansi, Sekolah, dan Pondok untuk 12 desa wilayah kerja UPT Puskesmas Kebonagung.
            </p>
          </div>

          {/* Public Aggregate Capaian CKG Summary Card */}
          {summary && (
            <div className="rounded-2xl bg-[#072B24]/78 backdrop-blur-md border border-white/18 p-4 sm:p-5 text-white shadow-lg">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-[11px] font-medium text-[#AEE3D5] tracking-wide uppercase">
                    Capaian CKG Tahun {summary.tahun}
                  </p>
                  <p className="text-xl sm:text-2xl font-semibold font-mono tabular-nums mt-0.5">
                    {formatNumber(summary.totalHadir)}{' '}
                    <span className="text-sm font-normal text-white/70">
                      / {formatNumber(summary.totalTarget)} peserta hadir
                    </span>
                  </p>
                </div>
                <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#6FE3C4] leading-none shrink-0">
                  {summary.pct}%
                </p>
              </div>

              <div className="mt-3 h-2 w-full rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#6FE3C4] transition-all duration-500"
                  style={{ width: `${Math.min(100, summary.pct)}%` }}
                />
              </div>

              <p className="mt-2.5 text-[11px] text-white/75 tabular-nums">
                {formatNumber(summary.totalKegiatan)} kegiatan terlaksana · {summary.desaAktif} dari {summary.totalDesa} desa aktif
              </p>

              <div className="mt-4 pt-3.5 border-t border-white/14 grid grid-cols-2 gap-3">
                {summary.categories.map((cat) => (
                  <div
                    key={cat.key}
                    className="rounded-xl bg-white/[0.07] border border-white/10 px-3 py-2.5"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[11px] font-medium text-white/85 truncate">
                        {cat.label}
                      </span>
                      <span className="text-xs font-mono tabular-nums font-semibold text-[#6FE3C4] shrink-0">
                        {cat.pct}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#6FE3C4]/90 transition-all duration-500"
                        style={{ width: `${Math.min(100, cat.pct)}%` }}
                      />
                    </div>
                    <p className="mt-1 text-[10px] font-mono tabular-nums text-white/65">
                      {formatNumber(cat.hadir)} / {formatNumber(cat.target)} · {cat.kegiatan} keg.
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <p className="text-xs text-white/65">
            {PUSKESMAS_ADDRESS}
          </p>
        </div>
      </div>

      {/* Right login form panel */}
      <div className="flex-1 flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-14 xl:px-20 bg-[#FFFFFF] border-t lg:border-t-0 lg:border-l border-[#E2E8E4]">
        <div className="w-full max-w-md mx-auto">
          <div className="mb-8">
            <h2 className="text-2xl font-semibold text-[#14201C] tracking-tight">
              Masuk ke SIM-CKG
            </h2>
            <p className="mt-1.5 text-sm text-[#52635D]">
              Gunakan akun Admin Tata Usaha, PJ CKG, atau Karyawan untuk melanjutkan.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <div>
              <label
                htmlFor="login-identifier"
                className="block text-sm font-medium text-[#1F302A] mb-1.5"
              >
                User ID / Email
              </label>
              <div className="relative">
                <User
                  className="w-4 h-4 text-[#6B7D76] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Contoh: kebonagung.tu@gmail.com, pjckg, atau ckgpkm"
                  className="w-full h-11 pl-10 pr-4 rounded-lg border border-[#CFD8D4] bg-white text-sm text-[#14201C] placeholder:text-[#8A9993] focus:border-[#0F6B5B] focus:ring-2 focus:ring-[#0F6B5B]/15 focus:outline-none transition-colors"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-sm font-medium text-[#1F302A] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-[#6B7D76] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password Anda"
                  className="w-full h-11 pl-10 pr-11 rounded-lg border border-[#CFD8D4] bg-white text-sm text-[#14201C] placeholder:text-[#8A9993] focus:border-[#0F6B5B] focus:ring-2 focus:ring-[#0F6B5B]/15 focus:outline-none transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#6B7D76] hover:text-[#14201C] rounded-md transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 px-4 rounded-lg bg-[#0F6B5B] hover:bg-[#0B5447] disabled:opacity-60 text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>{loading ? 'Memproses...' : 'Masuk'}</span>
              {!loading && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
            </button>
          </form>

          <div className="mt-8 pt-6 border-t border-[#E6ECE9] space-y-2">
            <p className="text-xs font-medium text-[#3C4F48]">
              Tingkat Akses Pengguna
            </p>
            <p className="text-xs text-[#64756F] leading-relaxed">
              Tersedia 3 hak akses: <strong className="text-[#3C4F48]">Admin</strong> (kelola penuh &amp; pegawai), <strong className="text-[#3C4F48]">PJ CKG</strong> (kelola jadwal, entri/ubah CKG, &amp; unduh laporan), serta <strong className="text-[#3C4F48]">Karyawan</strong> (entri data CKG, lihat jadwal, &amp; lihat hasil).
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
