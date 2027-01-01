import { mutationGeneric, queryGeneric } from 'convex/server';
import { v } from 'convex/values';
import { assertManager, requireSessionUser } from './lib/auth.ts';
import {
  DESA_SET,
  MASYARAKAT_PLACE_SET,
  mapActivityDoc,
} from './lib/constants.ts';

const categoryValidator = v.union(
  v.literal('masyarakat'),
  v.literal('instansi'),
  v.literal('sekolah'),
  v.literal('pondok'),
);

function validateActivityInput(args: {
  kategori: 'masyarakat' | 'instansi' | 'sekolah' | 'pondok';
  tanggal: string;
  desa: string;
  tempatMasyarakatType?: string | null;
  tempatMasyarakatCustom?: string | null;
  tempatInstansi?: string | null;
  namaSekolah?: string | null;
  alamatSekolah?: string | null;
  namaPondok?: string | null;
  alamatPondok?: string | null;
  sasaran: number;
  pesertaHadir: number;
  petugasCkg: string;
}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(args.tanggal)) {
    throw new Error('Format tanggal tidak valid (YYYY-MM-DD).');
  }
  if (!DESA_SET.has(args.desa)) {
    throw new Error('Nama desa bukan bagian dari 12 desa wilayah kerja Puskesmas Kebonagung.');
  }
  if (!Number.isFinite(args.sasaran) || args.sasaran < 0 || !Number.isFinite(args.pesertaHadir) || args.pesertaHadir < 0) {
    throw new Error('Sasaran dan Peserta Hadir harus berupa angka >= 0.');
  }
  if (!args.petugasCkg.trim()) {
    throw new Error('Nama petugas CKG wajib diisi.');
  }
  if (args.kategori === 'masyarakat') {
    if (!args.tempatMasyarakatType || !MASYARAKAT_PLACE_SET.has(args.tempatMasyarakatType)) {
      throw new Error('Pilih tempat pelaksanaan CKG Masyarakat.');
    }
    if (args.tempatMasyarakatType === 'Lainnya' && !args.tempatMasyarakatCustom?.trim()) {
      throw new Error('Isi nama tempat CKG lainnya.');
    }
  } else if (args.kategori === 'instansi') {
    if (!args.tempatInstansi?.trim()) {
      throw new Error('Nama Instansi wajib diisi.');
    }
  } else if (args.kategori === 'sekolah') {
    if (!args.namaSekolah?.trim() || !args.alamatSekolah?.trim()) {
      throw new Error('Nama dan alamat sekolah wajib diisi.');
    }
  } else if (args.kategori === 'pondok') {
    if (!args.namaPondok?.trim() || !args.alamatPondok?.trim()) {
      throw new Error('Nama dan alamat pondok wajib diisi.');
    }
  }
}

export const list = queryGeneric({
  args: {
    token: v.string(),
    kategori: v.optional(v.string()),
    desa: v.optional(v.string()),
    startDate: v.optional(v.string()),
    endDate: v.optional(v.string()),
    q: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireSessionUser(ctx, args.token);
    const docs = await ctx.db.query('activities').collect();
    const queryText = (args.q || '').trim().toLowerCase();

    return docs
      .filter((a) => {
        if (args.kategori && args.kategori !== 'semua' && a.kategori !== args.kategori) return false;
        if (args.desa && args.desa !== 'semua' && a.desa !== args.desa) return false;
        if (args.startDate && a.tanggal < args.startDate) return false;
        if (args.endDate && a.tanggal > args.endDate) return false;
        if (queryText) {
          const hay = [
            a.desa,
            a.tempatMasyarakatType || '',
            a.tempatMasyarakatCustom || '',
            a.tempatInstansi || '',
            a.namaSekolah || '',
            a.alamatSekolah || '',
            a.namaPondok || '',
            a.alamatPondok || '',
            a.petugasCkg,
            a.catatan,
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(queryText)) return false;
        }
        return true;
      })
      .sort((a, b) =>
        b.tanggal === a.tanggal
          ? b.createdAt.localeCompare(a.createdAt)
          : b.tanggal.localeCompare(a.tanggal),
      )
      .map(mapActivityDoc);
  },
});

export const create = mutationGeneric({
  args: {
    token: v.string(),
    kategori: categoryValidator,
    tanggal: v.string(),
    desa: v.string(),
    tempatMasyarakatType: v.optional(v.union(v.string(), v.null())),
    tempatMasyarakatCustom: v.optional(v.union(v.string(), v.null())),
    tempatInstansi: v.optional(v.union(v.string(), v.null())),
    namaSekolah: v.optional(v.union(v.string(), v.null())),
    alamatSekolah: v.optional(v.union(v.string(), v.null())),
    jenjangSekolah: v.optional(v.union(v.string(), v.null())),
    namaPondok: v.optional(v.union(v.string(), v.null())),
    alamatPondok: v.optional(v.union(v.string(), v.null())),
    sasaran: v.number(),
    pesertaHadir: v.number(),
    petugasCkg: v.string(),
    catatan: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSessionUser(ctx, args.token);
    validateActivityInput(args);
    const now = new Date().toISOString();
    const id = await ctx.db.insert('activities', {
      kategori: args.kategori,
      tanggal: args.tanggal,
      desa: args.desa,
      tempatMasyarakatType:
        args.kategori === 'masyarakat' ? (args.tempatMasyarakatType || null) : null,
      tempatMasyarakatCustom:
        args.kategori === 'masyarakat' ? (args.tempatMasyarakatCustom?.trim() || null) : null,
      tempatInstansi: args.kategori === 'instansi' ? (args.tempatInstansi?.trim() || null) : null,
      namaSekolah: args.kategori === 'sekolah' ? (args.namaSekolah?.trim() || null) : null,
      alamatSekolah: args.kategori === 'sekolah' ? (args.alamatSekolah?.trim() || null) : null,
      jenjangSekolah: args.kategori === 'sekolah' ? (args.jenjangSekolah || null) : null,
      namaPondok: args.kategori === 'pondok' ? (args.namaPondok?.trim() || null) : null,
      alamatPondok: args.kategori === 'pondok' ? (args.alamatPondok?.trim() || null) : null,
      sasaran: Math.round(args.sasaran),
      pesertaHadir: Math.round(args.pesertaHadir),
      petugasCkg: args.petugasCkg.trim(),
      catatan: (args.catatan || '').trim(),
      createdByUserId: user.userId,
      createdByName: user.nama,
      createdAt: now,
      updatedAt: now,
    });
    const doc = await ctx.db.get(id);
    return mapActivityDoc(doc!);
  },
});

export const update = mutationGeneric({
  args: {
    token: v.string(),
    id: v.id('activities'),
    kategori: categoryValidator,
    tanggal: v.string(),
    desa: v.string(),
    tempatMasyarakatType: v.optional(v.union(v.string(), v.null())),
    tempatMasyarakatCustom: v.optional(v.union(v.string(), v.null())),
    tempatInstansi: v.optional(v.union(v.string(), v.null())),
    namaSekolah: v.optional(v.union(v.string(), v.null())),
    alamatSekolah: v.optional(v.union(v.string(), v.null())),
    jenjangSekolah: v.optional(v.union(v.string(), v.null())),
    namaPondok: v.optional(v.union(v.string(), v.null())),
    alamatPondok: v.optional(v.union(v.string(), v.null())),
    sasaran: v.number(),
    pesertaHadir: v.number(),
    petugasCkg: v.string(),
    catatan: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSessionUser(ctx, args.token);
    assertManager(user);
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error('Data kegiatan tidak ditemukan.');
    validateActivityInput(args);

    await ctx.db.patch(args.id, {
      kategori: args.kategori,
      tanggal: args.tanggal,
      desa: args.desa,
      tempatMasyarakatType:
        args.kategori === 'masyarakat' ? (args.tempatMasyarakatType || null) : null,
      tempatMasyarakatCustom:
        args.kategori === 'masyarakat' ? (args.tempatMasyarakatCustom?.trim() || null) : null,
      tempatInstansi: args.kategori === 'instansi' ? (args.tempatInstansi?.trim() || null) : null,
      namaSekolah: args.kategori === 'sekolah' ? (args.namaSekolah?.trim() || null) : null,
      alamatSekolah: args.kategori === 'sekolah' ? (args.alamatSekolah?.trim() || null) : null,
      jenjangSekolah: args.kategori === 'sekolah' ? (args.jenjangSekolah || null) : null,
      namaPondok: args.kategori === 'pondok' ? (args.namaPondok?.trim() || null) : null,
      alamatPondok: args.kategori === 'pondok' ? (args.alamatPondok?.trim() || null) : null,
      sasaran: Math.round(args.sasaran),
      pesertaHadir: Math.round(args.pesertaHadir),
      petugasCkg: args.petugasCkg.trim(),
      catatan: (args.catatan || '').trim(),
      updatedAt: new Date().toISOString(),
    });
    const doc = await ctx.db.get(args.id);
    return mapActivityDoc(doc!);
  },
});

export const remove = mutationGeneric({
  args: {
    token: v.string(),
    id: v.id('activities'),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSessionUser(ctx, args.token);
    assertManager(user);
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error('Data kegiatan tidak ditemukan.');
    await ctx.db.delete(args.id);

    const agendas = await ctx.db.query('agendas').collect();
    for (const ag of agendas) {
      if (ag.linkedActivityId === String(args.id)) {
        await ctx.db.patch(ag._id, { linkedActivityId: null });
      }
    }
    return { ok: true };
  },
});
