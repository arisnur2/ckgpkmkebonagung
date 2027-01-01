import { mutationGeneric, queryGeneric } from 'convex/server';
import { v } from 'convex/values';
import { assertManager, requireSessionUser } from './lib/auth.ts';
import {
  DESA_MAP,
  DESA_SET,
  mapActivityDoc,
  mapAgendaDoc,
  type ConvexAgendaStatus,
  type ConvexCategory,
} from './lib/constants.ts';

const categoryValidator = v.union(
  v.literal('masyarakat'),
  v.literal('instansi'),
  v.literal('sekolah'),
  v.literal('pondok'),
);

const statusValidator = v.union(
  v.literal('Terjadwal'),
  v.literal('Berlangsung'),
  v.literal('Selesai'),
  v.literal('Dibatalkan'),
);

function resolveAgendaLocation(args: {
  kategori: ConvexCategory;
  tempat: string;
  namaInstansi?: string | null;
  namaSekolah?: string | null;
  namaPondok?: string | null;
}) {
  const namaInstansi =
    args.kategori === 'instansi' ? (args.namaInstansi || args.tempat || '').trim() : null;
  const namaSekolah =
    args.kategori === 'sekolah' ? (args.namaSekolah || args.tempat || '').trim() : null;
  const namaPondok =
    args.kategori === 'pondok' ? (args.namaPondok || args.tempat || '').trim() : null;

  if (args.kategori === 'instansi' && !namaInstansi) {
    throw new Error('Nama Instansi wajib diisi untuk agenda CKG Instansi.');
  }
  if (args.kategori === 'sekolah' && !namaSekolah) {
    throw new Error('Nama Sekolah wajib diisi untuk agenda CKG Sekolah.');
  }
  if (args.kategori === 'pondok' && !namaPondok) {
    throw new Error('Nama Pondok wajib diisi untuk agenda CKG Pondok.');
  }

  const tempat =
    args.kategori === 'instansi'
      ? namaInstansi || ''
      : args.kategori === 'sekolah'
        ? namaSekolah || ''
        : args.kategori === 'pondok'
          ? namaPondok || ''
          : args.tempat.trim();

  if (!tempat) {
    throw new Error('Lokasi/tempat wajib diisi.');
  }

  return { namaInstansi, namaSekolah, namaPondok, tempat };
}

export const list = queryGeneric({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    await requireSessionUser(ctx, args.token);
    const docs = await ctx.db.query('agendas').collect();
    return docs.sort((a, b) => a.tanggal.localeCompare(b.tanggal)).map(mapAgendaDoc);
  },
});

export const create = mutationGeneric({
  args: {
    token: v.string(),
    judul: v.string(),
    kategori: categoryValidator,
    tanggal: v.string(),
    waktuMulai: v.string(),
    waktuSelesai: v.string(),
    desa: v.string(),
    tempat: v.string(),
    namaInstansi: v.optional(v.union(v.string(), v.null())),
    namaSekolah: v.optional(v.union(v.string(), v.null())),
    namaPondok: v.optional(v.union(v.string(), v.null())),
    alamat: v.string(),
    estimasiSasaran: v.number(),
    petugasRencana: v.string(),
    status: statusValidator,
    keterangan: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSessionUser(ctx, args.token);
    assertManager(user);
    if (!args.judul.trim()) throw new Error('Judul agenda wajib diisi.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.tanggal)) throw new Error('Format tanggal tidak valid.');
    if (!DESA_SET.has(args.desa)) throw new Error('Nama desa tidak valid.');

    const loc = resolveAgendaLocation(args);
    const now = new Date().toISOString();
    const id = await ctx.db.insert('agendas', {
      judul: args.judul.trim(),
      kategori: args.kategori,
      tanggal: args.tanggal,
      waktuMulai: args.waktuMulai || '08:00',
      waktuSelesai: args.waktuSelesai || '12:00',
      desa: args.desa,
      tempat: loc.tempat,
      namaInstansi: loc.namaInstansi,
      namaSekolah: loc.namaSekolah,
      namaPondok: loc.namaPondok,
      alamat: args.alamat.trim(),
      estimasiSasaran: Math.max(0, Math.round(args.estimasiSasaran)),
      petugasRencana: args.petugasRencana.trim(),
      status: args.status,
      keterangan: args.keterangan.trim(),
      linkedActivityId: null,
      createdByUserId: user.userId,
      createdAt: now,
      updatedAt: now,
    });
    const doc = await ctx.db.get(id);
    return mapAgendaDoc(doc!);
  },
});

export const update = mutationGeneric({
  args: {
    token: v.string(),
    id: v.id('agendas'),
    judul: v.string(),
    kategori: categoryValidator,
    tanggal: v.string(),
    waktuMulai: v.string(),
    waktuSelesai: v.string(),
    desa: v.string(),
    tempat: v.string(),
    namaInstansi: v.optional(v.union(v.string(), v.null())),
    namaSekolah: v.optional(v.union(v.string(), v.null())),
    namaPondok: v.optional(v.union(v.string(), v.null())),
    alamat: v.string(),
    estimasiSasaran: v.number(),
    petugasRencana: v.string(),
    status: statusValidator,
    keterangan: v.string(),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSessionUser(ctx, args.token);
    assertManager(user);
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error('Agenda tidak ditemukan.');
    if (!args.judul.trim()) throw new Error('Judul agenda wajib diisi.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.tanggal)) throw new Error('Format tanggal tidak valid.');
    if (!DESA_SET.has(args.desa)) throw new Error('Nama desa tidak valid.');

    const loc = resolveAgendaLocation(args);
    await ctx.db.patch(args.id, {
      judul: args.judul.trim(),
      kategori: args.kategori,
      tanggal: args.tanggal,
      waktuMulai: args.waktuMulai || '08:00',
      waktuSelesai: args.waktuSelesai || '12:00',
      desa: args.desa,
      tempat: loc.tempat,
      namaInstansi: loc.namaInstansi,
      namaSekolah: loc.namaSekolah,
      namaPondok: loc.namaPondok,
      alamat: args.alamat.trim(),
      estimasiSasaran: Math.max(0, Math.round(args.estimasiSasaran)),
      petugasRencana: args.petugasRencana.trim(),
      status: args.status,
      keterangan: args.keterangan.trim(),
      updatedAt: new Date().toISOString(),
    });
    const doc = await ctx.db.get(args.id);
    return mapAgendaDoc(doc!);
  },
});

export const remove = mutationGeneric({
  args: { token: v.string(), id: v.id('agendas') },
  handler: async (ctx, args) => {
    const { user } = await requireSessionUser(ctx, args.token);
    assertManager(user);
    const existing = await ctx.db.get(args.id);
    if (!existing) throw new Error('Agenda tidak ditemukan.');
    await ctx.db.delete(args.id);
    return { ok: true };
  },
});

export const bulkImport = mutationGeneric({
  args: {
    token: v.string(),
    rows: v.array(
      v.object({
        judul: v.optional(v.string()),
        kategori: v.optional(v.string()),
        tanggal: v.optional(v.string()),
        waktuMulai: v.optional(v.string()),
        waktuSelesai: v.optional(v.string()),
        desa: v.optional(v.string()),
        tempat: v.optional(v.string()),
        namaInstansi: v.optional(v.string()),
        namaSekolah: v.optional(v.string()),
        namaPondok: v.optional(v.string()),
        alamat: v.optional(v.string()),
        estimasiSasaran: v.optional(v.number()),
        petugasRencana: v.optional(v.string()),
        status: v.optional(v.string()),
        keterangan: v.optional(v.string()),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSessionUser(ctx, args.token);
    assertManager(user);

    const validStatuses: Record<string, ConvexAgendaStatus> = {
      terjadwal: 'Terjadwal',
      berlangsung: 'Berlangsung',
      selesai: 'Selesai',
      dibatalkan: 'Dibatalkan',
    };
    const now = new Date().toISOString();
    let inserted = 0;
    let skipped = 0;
    const errors: Array<{ row: number; judul: string; message: string }> = [];

    for (let i = 0; i < args.rows.length; i++) {
      const r = args.rows[i];
      const rowNum = i + 2;
      const judul = (r.judul || '').trim();
      const tanggal = (r.tanggal || '').trim();
      const desaKey = (r.desa || '').trim().replace(/^desa\s+/i, '').toLowerCase();
      const desaMatched = DESA_MAP.get(desaKey);
      const rawKat = (r.kategori || 'masyarakat').toLowerCase();
      const kategori: ConvexCategory = rawKat.includes('instansi')
        ? 'instansi'
        : rawKat.includes('pondok') || rawKat.includes('pesantren') || rawKat.includes('ponpes')
          ? 'pondok'
          : rawKat.includes('sekolah')
            ? 'sekolah'
            : 'masyarakat';
      const rawTempat = (r.tempat || '').trim();
      const namaInstansi =
        kategori === 'instansi' ? (r.namaInstansi || rawTempat).trim() : null;
      const namaSekolah =
        kategori === 'sekolah' ? (r.namaSekolah || rawTempat).trim() : null;
      const namaPondok =
        kategori === 'pondok' ? (r.namaPondok || rawTempat).trim() : null;
      const tempat =
        kategori === 'instansi'
          ? namaInstansi || rawTempat
          : kategori === 'sekolah'
            ? namaSekolah || rawTempat
            : kategori === 'pondok'
              ? namaPondok || rawTempat
              : rawTempat;

      if (!judul || !/^\d{4}-\d{2}-\d{2}$/.test(tanggal) || !desaMatched || !tempat) {
        errors.push({
          row: rowNum,
          judul: judul || '-',
          message: 'Judul, tanggal (YYYY-MM-DD), desa (12 desa), dan tempat/nama instansi/sekolah/pondok wajib valid.',
        });
        skipped++;
        continue;
      }

      const status = validStatuses[(r.status || '').toLowerCase()] || 'Terjadwal';
      await ctx.db.insert('agendas', {
        judul,
        kategori,
        tanggal,
        waktuMulai: (r.waktuMulai || '08:00').trim() || '08:00',
        waktuSelesai: (r.waktuSelesai || '12:00').trim() || '12:00',
        desa: desaMatched,
        tempat,
        namaInstansi,
        namaSekolah,
        namaPondok,
        alamat: (r.alamat || '').trim(),
        estimasiSasaran: Math.max(0, Math.round(Number(r.estimasiSasaran || 0))),
        petugasRencana: (r.petugasRencana || '').trim(),
        status,
        keterangan: (r.keterangan || '').trim(),
        linkedActivityId: null,
        createdByUserId: user.userId,
        createdAt: now,
        updatedAt: now,
      });
      inserted++;
    }

    return { inserted, skipped, errors };
  },
});

export const complete = mutationGeneric({
  args: {
    token: v.string(),
    id: v.id('agendas'),
    tempatMasyarakatType: v.optional(v.union(v.string(), v.null())),
    tempatMasyarakatCustom: v.optional(v.union(v.string(), v.null())),
    sasaran: v.number(),
    pesertaHadir: v.number(),
    petugasCkg: v.string(),
    catatan: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSessionUser(ctx, args.token);
    assertManager(user);
    const ag = await ctx.db.get(args.id);
    if (!ag) throw new Error('Agenda tidak ditemukan.');
    if (!args.petugasCkg.trim()) throw new Error('Nama petugas CKG wajib diisi.');

    const now = new Date().toISOString();
    const actId = await ctx.db.insert('activities', {
      kategori: ag.kategori,
      tanggal: ag.tanggal,
      desa: ag.desa,
      tempatMasyarakatType:
        ag.kategori === 'masyarakat' ? (args.tempatMasyarakatType || 'ILP') : null,
      tempatMasyarakatCustom:
        ag.kategori === 'masyarakat' ? (args.tempatMasyarakatCustom || ag.tempat) : null,
      tempatInstansi: ag.kategori === 'instansi' ? (ag.namaInstansi || ag.tempat) : null,
      namaSekolah: ag.kategori === 'sekolah' ? (ag.namaSekolah || ag.tempat) : null,
      alamatSekolah:
        ag.kategori === 'sekolah' ? (ag.alamat || `Desa ${ag.desa}, Kec. Kebonagung`) : null,
      jenjangSekolah: ag.kategori === 'sekolah' ? 'SD/MI' : null,
      namaPondok: ag.kategori === 'pondok' ? (ag.namaPondok || ag.tempat) : null,
      alamatPondok:
        ag.kategori === 'pondok' ? (ag.alamat || `Desa ${ag.desa}, Kec. Kebonagung`) : null,
      sasaran: Math.max(0, Math.round(args.sasaran)),
      pesertaHadir: Math.max(0, Math.round(args.pesertaHadir)),
      petugasCkg: args.petugasCkg.trim(),
      catatan: (args.catatan || ag.keterangan || '').trim(),
      createdByUserId: user.userId,
      createdByName: user.nama,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.patch(args.id, {
      status: 'Selesai',
      linkedActivityId: String(actId),
      updatedAt: now,
    });

    const updatedAg = await ctx.db.get(args.id);
    const createdAct = await ctx.db.get(actId);
    return {
      agenda: mapAgendaDoc(updatedAg!),
      activity: mapActivityDoc(createdAct!),
    };
  },
});
