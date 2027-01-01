import {
  internalActionGeneric,
  internalMutationGeneric,
  makeFunctionReference,
} from 'convex/server';
import { v } from 'convex/values';
import { DESA_LIST, normalizeUserId } from './lib/constants.ts';
import { hashPassword } from './lib/crypto.ts';

const seedTargetsRef = makeFunctionReference<'mutation'>('seed:seedTargetsInternal');
const seedUsersRef = makeFunctionReference<'mutation'>('seed:seedUsersInternal');

export const seedTargetsInternal = internalMutationGeneric({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db.query('villageTargets').collect();
    if (existing.length > 0) return { seededTargets: 0 };

    const tahun = new Date().getFullYear();
    for (let idx = 0; idx < DESA_LIST.length; idx++) {
      const desa = DESA_LIST[idx];
      const isCore = desa === 'Kebonagung' || desa === 'Purwoasri' || desa === 'Gawang';
      const isHigh = desa === 'Banjarjo' || desa === 'Sidomulyo' || desa === 'Kalipelus';
      await ctx.db.insert('villageTargets', {
        desa,
        tahun,
        targetMasyarakat: isCore ? 260 : isHigh ? 200 : 140 + (idx % 3) * 20,
        targetInstansi: isCore ? 80 : isHigh ? 45 : 30,
        targetSekolah: isCore ? 180 : isHigh ? 120 : 90 + (idx % 2) * 20,
        targetPondok: isCore ? 60 : isHigh ? 40 : 25,
      });
    }
    return { seededTargets: DESA_LIST.length };
  },
});

export const seedUsersInternal = internalMutationGeneric({
  args: {
    users: v.array(
      v.object({
        nama: v.string(),
        userId: v.string(),
        passwordHash: v.string(),
        passwordSalt: v.string(),
        role: v.union(v.literal('admin'), v.literal('pj_ckg'), v.literal('karyawan')),
        jabatan: v.string(),
        unit: v.string(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const now = new Date().toISOString();
    let inserted = 0;
    for (const u of args.users) {
      const exists = await ctx.db
        .query('users')
        .withIndex('by_userId', (q) => q.eq('userId', u.userId))
        .first();
      if (exists) continue;
      await ctx.db.insert('users', {
        ...u,
        status: 'Aktif',
        createdAt: now,
        updatedAt: now,
      });
      inserted++;
    }
    return { seededUsers: inserted };
  },
});

/**
 * Jalankan satu kali dari Convex Dashboard atau CLI:
 *   npx convex run seed:bootstrap
 * Membaca credential awal dari Environment Variables Convex (tidak di-hardcode):
 *   SEED_ADMIN_USER, SEED_ADMIN_PASSWORD
 *   SEED_PJ_USER, SEED_PJ_PASSWORD
 *   SEED_STAFF_USER, SEED_STAFF_PASSWORD
 */
export const bootstrap = internalActionGeneric({
  args: {},
  handler: async (ctx): Promise<{ seededTargets: number; seededUsers: number }> => {
    const tgtRes = (await ctx.runMutation(seedTargetsRef, {})) as { seededTargets: number };

    const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env || {};
    const usersToCreate: Array<{
      nama: string;
      userId: string;
      passwordHash: string;
      passwordSalt: string;
      role: 'admin' | 'pj_ckg' | 'karyawan';
      jabatan: string;
      unit: string;
    }> = [];

    if (env.SEED_ADMIN_PASSWORD) {
      const h = await hashPassword(env.SEED_ADMIN_PASSWORD);
      usersToCreate.push({
        nama: 'Admin TU Puskesmas Kebonagung',
        userId: normalizeUserId(env.SEED_ADMIN_USER || 'kebonagung.tu@gmail.com'),
        passwordHash: h.hash,
        passwordSalt: h.salt,
        role: 'admin',
        jabatan: 'Kepala Tata Usaha / Admin SIM-CKG',
        unit: 'Tata Usaha',
      });
    }
    if (env.SEED_PJ_PASSWORD) {
      const h = await hashPassword(env.SEED_PJ_PASSWORD);
      usersToCreate.push({
        nama: 'PJ CKG Puskesmas Kebonagung',
        userId: normalizeUserId(env.SEED_PJ_USER || 'pjckg'),
        passwordHash: h.hash,
        passwordSalt: h.salt,
        role: 'pj_ckg',
        jabatan: 'Penanggung Jawab CKG',
        unit: 'Promosi Kesehatan & PTM',
      });
    }
    if (env.SEED_STAFF_PASSWORD) {
      const h = await hashPassword(env.SEED_STAFF_PASSWORD);
      usersToCreate.push({
        nama: 'Tim Petugas CKG Puskesmas',
        userId: normalizeUserId(env.SEED_STAFF_USER || 'ckgpkm'),
        passwordHash: h.hash,
        passwordSalt: h.salt,
        role: 'karyawan',
        jabatan: 'Petugas Lapangan CKG',
        unit: 'Promosi Kesehatan & PTM',
      });
    }

    const usrRes =
      usersToCreate.length > 0
        ? ((await ctx.runMutation(seedUsersRef, { users: usersToCreate })) as { seededUsers: number })
        : { seededUsers: 0 };

    return {
      seededTargets: tgtRes.seededTargets,
      seededUsers: usrRes.seededUsers,
    };
  },
});
