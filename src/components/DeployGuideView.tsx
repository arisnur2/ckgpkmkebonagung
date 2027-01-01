import React, { useState } from 'react';
import { Copy, Check } from 'lucide-react';

const CMD_STEPS = [
  {
    title: '1. Buat database Cloudflare D1',
    cmd: 'npx wrangler d1 create sim-ckg-kebonagung',
    note: 'Salin nilai database_id hasil perintah ini ke dalam file wrangler.toml.',
  },
  {
    title: '2. Terapkan skema tabel D1',
    cmd: 'npx wrangler d1 execute sim-ckg-kebonagung --remote --file=./d1/schema.sql',
    note: 'Membuat tabel users, sessions, activities, agendas, dan village_targets.',
  },
  {
    title: '3. Isi data awal 12 desa wilayah kerja Puskesmas Kebonagung',
    cmd: 'npx wrangler d1 execute sim-ckg-kebonagung --remote --file=./d1/seed.sql',
    note: 'Mengisi target awal 12 desa serta akun awal sesuai konfigurasi.',
  },
  {
    title: '4. Simpan secret & deploy Worker',
    cmd: 'npx wrangler secret put SESSION_SECRET && npx wrangler deploy',
    note: 'Atur SESSION_SECRET, SEED_ADMIN_PASSWORD, SEED_PJ_PASSWORD, dan SEED_STAFF_PASSWORD lewat secret Wrangler sebelum produksi.',
  },
];

export function DeployGuideView() {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const handleCopy = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold text-[#14201C] tracking-tight">
          Kesiapan GitHub, Cloudflare Worker & D1
        </h1>
        <p className="text-sm text-[#5A6B65] mt-1">
          Repositori ini telah dilengkapi file konfigurasi, skema database SQLite (D1), dan backend Worker agar siap dihubungkan dari GitHub ke Cloudflare.
        </p>
      </div>

      <div className="bg-white border border-[#E2E8E4] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8E4]">
          <h2 className="text-base font-semibold text-[#14201C]">Berkas Cloudflare di Repositori</h2>
        </div>
        <div className="divide-y divide-[#EEF2F0] text-xs">
          {[
            { path: 'wrangler.toml', desc: 'Konfigurasi Cloudflare Worker, static assets dist/, dan binding D1 (DB).' },
            { path: 'd1/schema.sql', desc: 'Struktur tabel users, sessions, activities, agendas, dan village_targets.' },
            { path: 'd1/seed.sql', desc: 'Data awal target 12 desa wilayah kerja UPT Puskesmas Kebonagung Pacitan.' },
            { path: 'worker/index.ts', desc: 'Endpoint /api/* lengkap menggunakan D1 prepared statements dan enkripsi password.' },
            { path: 'docs/PANDUAN_DEPLOY_CLOUDFLARE.md', desc: 'Langkah lengkap menghubungkan repository GitHub ke Cloudflare.' },
          ].map((item) => (
            <div key={item.path} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <code className="font-mono font-medium text-[#0B5447]">{item.path}</code>
              <span className="text-[#52635D]">{item.desc}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white border border-[#E2E8E4] rounded-xl p-5 space-y-5">
        <h2 className="text-base font-semibold text-[#14201C]">Urutan Perintah Deploy</h2>
        {CMD_STEPS.map((s, idx) => (
          <div key={s.title} className="space-y-1.5">
            <p className="text-sm font-medium text-[#14201C]">{s.title}</p>
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-[#F4F7F6] border border-[#DCE4E0]">
              <code className="text-xs font-mono text-[#14201C] break-all">{s.cmd}</code>
              <button
                type="button"
                onClick={() => handleCopy(s.cmd, idx)}
                aria-label="Salin perintah"
                className="p-1.5 rounded-md text-[#52635D] hover:text-[#0F6B5B] hover:bg-white shrink-0 cursor-pointer"
              >
                {copiedIdx === idx ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-xs text-[#64756F]">{s.note}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
