import React, { useState } from 'react';
import { Copy, Check } from 'lucide-react';

type GuideTab = 'convex' | 'cloudflare';

const CONVEX_STEPS = [
  {
    title: '1. Inisialisasi & login ke akun Convex',
    cmd: 'npx convex dev',
    note: 'Jalankan di root proyek setelah clone dari GitHub. Ikuti browser untuk membuat project Convex baru dan biarkan Convex menyinkronkan folder convex/.',
  },
  {
    title: '2. Simpan environment variable akun awal di Convex',
    cmd: 'npx convex env set SEED_ADMIN_USER kebonagung.tu@gmail.com && npx convex env set SEED_ADMIN_PASSWORD "<password_admin>" && npx convex env set SEED_PJ_USER pjckg && npx convex env set SEED_PJ_PASSWORD "<password_pj>" && npx convex env set SEED_STAFF_USER ckgpkm && npx convex env set SEED_STAFF_PASSWORD "<password_karyawan>"',
    note: 'Password tidak disimpan di source code. Atur lewat Convex Environment Variables (CLI atau menu Settings → Environment Variables di Convex Dashboard).',
  },
  {
    title: '3. Jalankan seed awal (12 desa & 3 akun peran)',
    cmd: 'npx convex run seed:bootstrap',
    note: 'Aman dijalankan ulang — tidak akan menimpa target atau akun yang sudah ada di database Convex.',
  },
  {
    title: '4. Deploy backend Convex ke produksi',
    cmd: 'npx convex deploy',
    note: 'Catat URL deployment produksi (contoh: https://nama-project.convex.cloud) untuk dipasang di Vercel / Netlify.',
  },
  {
    title: '5. Deploy tampilan web di Vercel / Netlify',
    cmd: 'VITE_CONVEX_URL=https://nama-project.convex.cloud npm run build',
    note: 'Tambahkan Environment Variable VITE_CONVEX_URL pada pengaturan project Vercel atau Netlify yang terhubung ke GitHub. Aplikasi otomatis beralih dari server lokal ke Convex.',
  },
];

const CONVEX_FILES = [
  { path: 'convex.json', desc: 'Konfigurasi direktori backend Convex (convex/).' },
  { path: 'convex/schema.ts', desc: 'Skema tabel users, sessions, activities, agendas, dan villageTargets beserta index.' },
  { path: 'convex/auth.ts', desc: 'Login, logout, dan cek sesi berbasis token acak SHA-256 & password PBKDF2-SHA256.' },
  { path: 'convex/activities.ts', desc: 'CRUD kegiatan CKG (Masyarakat, Instansi, Sekolah, Pondok) dengan kontrol 3 peran.' },
  { path: 'convex/agendas.ts', desc: 'Jadwal CKG, upload massal, dan konversi agenda menjadi kegiatan selesai.' },
  { path: 'convex/targets.ts', desc: 'Target sasaran per desa untuk 12 desa wilayah kerja Puskesmas Kebonagung.' },
  { path: 'convex/employees.ts', desc: 'Manajemen data karyawan & akun login (khusus Admin) tanpa mengekspos hash password.' },
  { path: 'convex/publicSummary.ts', desc: 'Ringkasan agregat Capaian CKG untuk halaman login (tanpa data pribadi).' },
  { path: 'convex/seed.ts', desc: 'Bootstrap awal target 12 desa dan 3 peran dari Convex Environment Variables.' },
  { path: 'docs/PANDUAN_DEPLOY_CONVEX.md', desc: 'Panduan lengkap deploy GitHub → Convex → Vercel/Netlify.' },
];

const CF_STEPS = [
  {
    title: '1. Login ke akun Cloudflare pilihan Anda (email bebas)',
    cmd: 'npx wrangler logout && npx wrangler login',
    note: 'Saat browser terbuka, login menggunakan email Cloudflare yang ingin Anda pakai (tidak harus sama dengan email AI Studio atau GitHub).',
  },
  {
    title: '2. Buat database Cloudflare D1',
    cmd: 'npx wrangler d1 create sim-ckg-kebonagung',
    note: 'Salin nilai database_id hasil perintah ini ke dalam file wrangler.toml.',
  },
  {
    title: '3. Terapkan skema tabel D1',
    cmd: 'npx wrangler d1 execute sim-ckg-kebonagung --remote --file=./d1/schema.sql',
    note: 'Membuat tabel users, sessions, activities, agendas, dan village_targets.',
  },
  {
    title: '4. Isi data awal 12 desa wilayah kerja Puskesmas Kebonagung',
    cmd: 'npx wrangler d1 execute sim-ckg-kebonagung --remote --file=./d1/seed.sql',
    note: 'Mengisi target awal 12 desa wilayah kerja UPT Puskesmas Kebonagung.',
  },
  {
    title: '5. Simpan secret kredensial 3 peran',
    cmd: 'npx wrangler secret put SESSION_SECRET && npx wrangler secret put SEED_ADMIN_PASSWORD && npx wrangler secret put SEED_PJ_PASSWORD && npx wrangler secret put SEED_STAFF_PASSWORD',
    note: 'Password disimpan aman sebagai secret Cloudflare (tidak ditulis di source code maupun wrangler.toml).',
  },
  {
    title: '6. Build tampilan web & deploy Worker',
    cmd: 'npm run build && npx wrangler deploy',
    note: 'Atau hubungkan repositori GitHub di Cloudflare Dashboard (Workers & Pages → Connect to Git) menggunakan akun Cloudflare pilihan Anda.',
  },
];

const CF_FILES = [
  { path: 'wrangler.toml', desc: 'Konfigurasi Cloudflare Worker, static assets dist/, dan binding D1 (DB).' },
  { path: 'd1/schema.sql', desc: 'Struktur tabel users, sessions, activities, agendas, dan village_targets.' },
  { path: 'd1/seed.sql', desc: 'Data awal target 12 desa wilayah kerja UPT Puskesmas Kebonagung Pacitan.' },
  { path: 'worker/index.ts', desc: 'Endpoint /api/* lengkap menggunakan D1 prepared statements dan enkripsi password.' },
  { path: 'docs/PANDUAN_DEPLOY_CLOUDFLARE.md', desc: 'Langkah lengkap menghubungkan repository GitHub ke Cloudflare dengan email pilihan Anda.' },
];

export function DeployGuideView() {
  const [tab, setTab] = useState<GuideTab>('cloudflare');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  const steps = tab === 'convex' ? CONVEX_STEPS : CF_STEPS;
  const files = tab === 'convex' ? CONVEX_FILES : CF_FILES;
  const convexUrl = (import.meta.env.VITE_CONVEX_URL || '').trim();

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold text-[#14201C] tracking-tight">
          Deploy & Database
        </h1>
        <p className="text-sm text-[#5A6B65] mt-1">
          Panduan utama memakai <strong>Cloudflare Worker & D1</strong> (satu platform untuk web & database, bebas memakai akun email Cloudflare lain). Mode aktif saat ini:{' '}
          <span className="font-semibold text-[#0B5447]">
            {convexUrl ? 'Convex' : 'Server Lokal (Preview)'}
          </span>
          .
        </p>
      </div>

      <div className="inline-flex rounded-lg border border-[#DCE4E0] bg-white p-1 gap-1">
        <button
          type="button"
          onClick={() => setTab('cloudflare')}
          className={`px-3.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
            tab === 'cloudflare'
              ? 'bg-[#0F6B5B] text-white'
              : 'text-[#52635D] hover:bg-[#F4F7F6]'
          }`}
        >
          Cloudflare Worker & D1 (Pilihan Utama)
        </button>
        <button
          type="button"
          onClick={() => setTab('convex')}
          className={`px-3.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
            tab === 'convex'
              ? 'bg-[#0F6B5B] text-white'
              : 'text-[#52635D] hover:bg-[#F4F7F6]'
          }`}
        >
          Convex + Vercel/Netlify (Alternatif)
        </button>
      </div>

      <div className="bg-white border border-[#E2E8E4] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8E4]">
          <h2 className="text-base font-semibold text-[#14201C]">
            {tab === 'convex' ? 'Berkas Backend Convex di Repositori' : 'Berkas Cloudflare di Repositori'}
          </h2>
        </div>
        <div className="divide-y divide-[#EEF2F0] text-xs">
          {files.map((item) => (
            <div key={item.path} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <code className="font-mono font-medium text-[#0B5447]">{item.path}</code>
              <span className="text-[#52635D] sm:text-right">{item.desc}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white border border-[#E2E8E4] rounded-xl p-5 space-y-5">
        <h2 className="text-base font-semibold text-[#14201C]">
          {tab === 'convex' ? 'Urutan Perintah Deploy Convex' : 'Urutan Perintah Deploy Cloudflare'}
        </h2>
        {steps.map((s, idx) => {
          const key = `${tab}-${idx}`;
          return (
            <div key={s.title} className="space-y-1.5">
              <p className="text-sm font-medium text-[#14201C]">{s.title}</p>
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-[#F4F7F6] border border-[#DCE4E0]">
                <code className="text-xs font-mono text-[#14201C] break-all">{s.cmd}</code>
                <button
                  type="button"
                  onClick={() => handleCopy(s.cmd, key)}
                  aria-label="Salin perintah"
                  className="p-1.5 rounded-md text-[#52635D] hover:text-[#0F6B5B] hover:bg-white shrink-0 cursor-pointer"
                >
                  {copiedKey === key ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-xs text-[#64756F]">{s.note}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
