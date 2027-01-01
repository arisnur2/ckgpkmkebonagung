import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

export default defineSchema({
  users: defineTable({
    nama: v.string(),
    userId: v.string(),
    passwordHash: v.string(),
    passwordSalt: v.string(),
    role: v.union(v.literal('admin'), v.literal('pj_ckg'), v.literal('karyawan')),
    jabatan: v.string(),
    unit: v.string(),
    status: v.union(v.literal('Aktif'), v.literal('Nonaktif')),
    createdAt: v.string(),
    updatedAt: v.string(),
  }).index('by_userId', ['userId']),

  sessions: defineTable({
    tokenHash: v.string(),
    userId: v.string(),
    expiresAt: v.number(),
    createdAt: v.string(),
  })
    .index('by_tokenHash', ['tokenHash'])
    .index('by_userId', ['userId'])
    .index('by_expiresAt', ['expiresAt']),

  activities: defineTable({
    kategori: v.union(
      v.literal('masyarakat'),
      v.literal('instansi'),
      v.literal('sekolah'),
      v.literal('pondok'),
    ),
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
    catatan: v.string(),
    createdByUserId: v.string(),
    createdByName: v.string(),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index('by_tanggal', ['tanggal'])
    .index('by_desa', ['desa'])
    .index('by_kategori', ['kategori']),

  agendas: defineTable({
    judul: v.string(),
    kategori: v.union(
      v.literal('masyarakat'),
      v.literal('instansi'),
      v.literal('sekolah'),
      v.literal('pondok'),
    ),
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
    status: v.union(
      v.literal('Terjadwal'),
      v.literal('Berlangsung'),
      v.literal('Selesai'),
      v.literal('Dibatalkan'),
    ),
    keterangan: v.string(),
    linkedActivityId: v.optional(v.union(v.string(), v.null())),
    createdByUserId: v.string(),
    createdAt: v.string(),
    updatedAt: v.string(),
  })
    .index('by_tanggal', ['tanggal'])
    .index('by_desa', ['desa']),

  villageTargets: defineTable({
    desa: v.string(),
    tahun: v.number(),
    targetMasyarakat: v.number(),
    targetInstansi: v.number(),
    targetSekolah: v.number(),
    targetPondok: v.number(),
  }).index('by_desa', ['desa']),
});
