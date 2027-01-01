import {
  actionGeneric,
  internalMutationGeneric,
  internalQueryGeneric,
  makeFunctionReference,
  mutationGeneric,
  queryGeneric,
} from 'convex/server';
import { v } from 'convex/values';
import { assertAdmin, requireSessionUser } from './lib/auth.ts';
import {
  normalizeRole,
  normalizeUserId,
  toPublicUser,
  type ConvexUserRole,
} from './lib/constants.ts';
import { hashPassword } from './lib/crypto.ts';

const verifyAdminRef = makeFunctionReference<'query'>('employees:verifyAdmin');
const insertEmployeeInternalRef = makeFunctionReference<'mutation'>('employees:insertEmployeeInternal');
const updateEmployeeInternalRef = makeFunctionReference<'mutation'>('employees:updateEmployeeInternal');
const bulkUpsertInternalRef = makeFunctionReference<'mutation'>('employees:bulkUpsertInternal');

const roleValidator = v.union(v.literal('admin'), v.literal('pj_ckg'), v.literal('karyawan'));
const statusValidator = v.union(v.literal('Aktif'), v.literal('Nonaktif'));

export const verifyAdmin = internalQueryGeneric({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const { user } = await requireSessionUser(ctx, args.token);
    assertAdmin(user);
    return toPublicUser(user);
  },
});

export const list = queryGeneric({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const { user } = await requireSessionUser(ctx, args.token);
    assertAdmin(user);
    const roleRank: Record<ConvexUserRole, number> = { admin: 0, pj_ckg: 1, karyawan: 2 };
    const rows = await ctx.db.query('users').collect();
    return rows
      .map(toPublicUser)
      .sort((a, b) =>
        a.role !== b.role ? roleRank[a.role] - roleRank[b.role] : a.nama.localeCompare(b.nama),
      );
  },
});

export const insertEmployeeInternal = internalMutationGeneric({
  args: {
    nama: v.string(),
    userId: v.string(),
    passwordHash: v.string(),
    passwordSalt: v.string(),
    role: roleValidator,
    jabatan: v.string(),
    unit: v.string(),
    status: statusValidator,
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query('users')
      .withIndex('by_userId', (q) => q.eq('userId', args.userId))
      .first();
    if (existing) {
      throw new Error(`User ID "${args.userId}" sudah terdaftar.`);
    }
    const now = new Date().toISOString();
    const id = await ctx.db.insert('users', {
      nama: args.nama,
      userId: args.userId,
      passwordHash: args.passwordHash,
      passwordSalt: args.passwordSalt,
      role: args.role,
      jabatan: args.jabatan,
      unit: args.unit,
      status: args.status,
      createdAt: now,
      updatedAt: now,
    });
    const doc = await ctx.db.get(id);
    return toPublicUser(doc!);
  },
});

export const create = actionGeneric({
  args: {
    token: v.string(),
    nama: v.string(),
    userId: v.string(),
    password: v.string(),
    jabatan: v.optional(v.string()),
    unit: v.optional(v.string()),
    role: roleValidator,
    status: statusValidator,
  },
  handler: async (ctx, args): Promise<ReturnType<typeof toPublicUser>> => {
    await ctx.runQuery(verifyAdminRef, { token: args.token });
    const nama = args.nama.trim();
    const userId = normalizeUserId(args.userId);
    if (!nama || userId.length < 3) {
      throw new Error('Nama dan User ID (minimal 3 karakter) wajib diisi.');
    }
    if (args.password.trim().length < 4) {
      throw new Error('Password minimal 4 karakter.');
    }
    const hashed = await hashPassword(args.password.trim());
    return (await ctx.runMutation(insertEmployeeInternalRef, {
      nama,
      userId,
      passwordHash: hashed.hash,
      passwordSalt: hashed.salt,
      role: args.role,
      jabatan: (args.jabatan || '').trim(),
      unit: (args.unit || '').trim(),
      status: args.status,
    })) as ReturnType<typeof toPublicUser>;
  },
});

export const updateEmployeeInternal = internalMutationGeneric({
  args: {
    actorId: v.string(),
    id: v.id('users'),
    nama: v.string(),
    userId: v.string(),
    passwordHash: v.optional(v.string()),
    passwordSalt: v.optional(v.string()),
    role: roleValidator,
    jabatan: v.string(),
    unit: v.string(),
    status: statusValidator,
  },
  handler: async (ctx, args) => {
    const prev = await ctx.db.get(args.id);
    if (!prev) throw new Error('Data karyawan tidak ditemukan.');

    if (String(prev._id) === args.actorId && args.status !== 'Aktif') {
      throw new Error('Tidak dapat menonaktifkan akun yang sedang digunakan.');
    }

    const conflict = await ctx.db
      .query('users')
      .withIndex('by_userId', (q) => q.eq('userId', args.userId))
      .first();
    if (conflict && String(conflict._id) !== String(args.id)) {
      throw new Error(`User ID "${args.userId}" sudah digunakan karyawan lain.`);
    }

    const patch: Record<string, any> = {
      nama: args.nama,
      userId: args.userId,
      role: args.role,
      jabatan: args.jabatan,
      unit: args.unit,
      status: args.status,
      updatedAt: new Date().toISOString(),
    };
    if (args.passwordHash && args.passwordSalt) {
      patch.passwordHash = args.passwordHash;
      patch.passwordSalt = args.passwordSalt;
    }

    await ctx.db.patch(args.id, patch);

    if (prev.userId !== args.userId) {
      const sessions = await ctx.db
        .query('sessions')
        .withIndex('by_userId', (q) => q.eq('userId', prev.userId))
        .collect();
      for (const s of sessions) {
        await ctx.db.patch(s._id, { userId: args.userId });
      }
    }
    if (args.status !== 'Aktif') {
      const sessions = await ctx.db
        .query('sessions')
        .withIndex('by_userId', (q) => q.eq('userId', args.userId))
        .collect();
      for (const s of sessions) {
        await ctx.db.delete(s._id);
      }
    }

    const doc = await ctx.db.get(args.id);
    return toPublicUser(doc!);
  },
});

export const update = actionGeneric({
  args: {
    token: v.string(),
    id: v.id('users'),
    nama: v.string(),
    userId: v.string(),
    password: v.optional(v.string()),
    jabatan: v.optional(v.string()),
    unit: v.optional(v.string()),
    role: roleValidator,
    status: statusValidator,
  },
  handler: async (ctx, args): Promise<ReturnType<typeof toPublicUser>> => {
    const actor = (await ctx.runQuery(verifyAdminRef, { token: args.token })) as { id: string };
    const nama = args.nama.trim();
    const userId = normalizeUserId(args.userId);
    if (!nama || userId.length < 3) {
      throw new Error('Nama dan User ID (minimal 3 karakter) wajib diisi.');
    }
    const rawPass = (args.password || '').trim();
    let passwordHash: string | undefined;
    let passwordSalt: string | undefined;
    if (rawPass.length > 0) {
      if (rawPass.length < 4) {
        throw new Error('Password baru minimal 4 karakter.');
      }
      const hashed = await hashPassword(rawPass);
      passwordHash = hashed.hash;
      passwordSalt = hashed.salt;
    }

    return (await ctx.runMutation(updateEmployeeInternalRef, {
      actorId: actor.id,
      id: args.id,
      nama,
      userId,
      passwordHash,
      passwordSalt,
      role: args.role,
      jabatan: (args.jabatan || '').trim(),
      unit: (args.unit || '').trim(),
      status: args.status,
    })) as ReturnType<typeof toPublicUser>;
  },
});

export const remove = mutationGeneric({
  args: { token: v.string(), id: v.id('users') },
  handler: async (ctx, args) => {
    const { user } = await requireSessionUser(ctx, args.token);
    assertAdmin(user);
    const target = await ctx.db.get(args.id);
    if (!target) throw new Error('Data karyawan tidak ditemukan.');
    if (String(target._id) === String(user._id)) {
      throw new Error('Tidak dapat menghapus akun yang sedang login.');
    }
    if (target.role === 'admin') {
      const allUsers = await ctx.db.query('users').collect();
      const activeAdmins = allUsers.filter((u) => u.role === 'admin' && u.status === 'Aktif');
      if (activeAdmins.length <= 1) {
        throw new Error('Minimal harus tersisa satu akun Admin aktif.');
      }
    }
    const sessions = await ctx.db
      .query('sessions')
      .withIndex('by_userId', (q) => q.eq('userId', target.userId))
      .collect();
    for (const s of sessions) {
      await ctx.db.delete(s._id);
    }
    await ctx.db.delete(args.id);
    return { ok: true };
  },
});

export const bulkUpsertInternal = internalMutationGeneric({
  args: {
    rows: v.array(
      v.object({
        rowNum: v.number(),
        nama: v.string(),
        userId: v.string(),
        passwordHash: v.optional(v.string()),
        passwordSalt: v.optional(v.string()),
        jabatan: v.string(),
        unit: v.string(),
        role: roleValidator,
        status: statusValidator,
      }),
    ),
    updateExisting: v.boolean(),
  },
  handler: async (ctx, args) => {
    const now = new Date().toISOString();
    let inserted = 0;
    let updated = 0;
    let skipped = 0;
    const errors: Array<{ row: number; userId: string; message: string }> = [];

    for (const row of args.rows) {
      const existing = await ctx.db
        .query('users')
        .withIndex('by_userId', (q) => q.eq('userId', row.userId))
        .first();
      if (existing) {
        if (!args.updateExisting) {
          skipped++;
          continue;
        }
        const patch: Record<string, any> = {
          nama: row.nama,
          jabatan: row.jabatan || existing.jabatan,
          unit: row.unit || existing.unit,
          role: row.role,
          status: row.status,
          updatedAt: now,
        };
        if (row.passwordHash && row.passwordSalt) {
          patch.passwordHash = row.passwordHash;
          patch.passwordSalt = row.passwordSalt;
        }
        await ctx.db.patch(existing._id, patch);
        updated++;
      } else {
        if (!row.passwordHash || !row.passwordSalt) {
          errors.push({
            row: row.rowNum,
            userId: row.userId,
            message: 'Karyawan baru wajib mengisi Password (min. 4 karakter).',
          });
          skipped++;
          continue;
        }
        await ctx.db.insert('users', {
          nama: row.nama,
          userId: row.userId,
          passwordHash: row.passwordHash,
          passwordSalt: row.passwordSalt,
          role: row.role,
          jabatan: row.jabatan,
          unit: row.unit,
          status: row.status,
          createdAt: now,
          updatedAt: now,
        });
        inserted++;
      }
    }

    return { inserted, updated, skipped, errors };
  },
});

export const bulkImport = actionGeneric({
  args: {
    token: v.string(),
    rows: v.array(
      v.object({
        nama: v.optional(v.string()),
        userId: v.optional(v.string()),
        password: v.optional(v.string()),
        jabatan: v.optional(v.string()),
        unit: v.optional(v.string()),
        role: v.optional(v.string()),
        status: v.optional(v.string()),
      }),
    ),
    updateExisting: v.boolean(),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{
    inserted: number;
    updated: number;
    skipped: number;
    errors: Array<{ row: number; userId: string; message: string }>;
  }> => {
    await ctx.runQuery(verifyAdminRef, { token: args.token });
    const prepared: Array<{
      rowNum: number;
      nama: string;
      userId: string;
      passwordHash?: string;
      passwordSalt?: string;
      jabatan: string;
      unit: string;
      role: ConvexUserRole;
      status: 'Aktif' | 'Nonaktif';
    }> = [];
    const preErrors: Array<{ row: number; userId: string; message: string }> = [];
    let preSkipped = 0;

    for (let i = 0; i < args.rows.length; i++) {
      const r = args.rows[i];
      const rowNum = i + 2;
      const nama = (r.nama || '').trim();
      const userId = normalizeUserId(r.userId || '');
      const rawPass = (r.password || '').trim();
      if (!nama || userId.length < 3) {
        preErrors.push({ row: rowNum, userId: userId || '-', message: 'Nama atau User ID tidak valid.' });
        preSkipped++;
        continue;
      }
      if (rawPass.length > 0 && rawPass.length < 4) {
        preErrors.push({ row: rowNum, userId, message: 'Password minimal 4 karakter.' });
        preSkipped++;
        continue;
      }
      const hashed = rawPass.length >= 4 ? await hashPassword(rawPass) : undefined;
      prepared.push({
        rowNum,
        nama,
        userId,
        passwordHash: hashed?.hash,
        passwordSalt: hashed?.salt,
        jabatan: (r.jabatan || '').trim(),
        unit: (r.unit || '').trim(),
        role: normalizeRole(r.role),
        status: r.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
      });
    }

    const res = (await ctx.runMutation(bulkUpsertInternalRef, {
      rows: prepared,
      updateExisting: args.updateExisting,
    })) as {
      inserted: number;
      updated: number;
      skipped: number;
      errors: Array<{ row: number; userId: string; message: string }>;
    };

    return {
      inserted: res.inserted,
      updated: res.updated,
      skipped: res.skipped + preSkipped,
      errors: [...preErrors, ...res.errors].sort((a, b) => a.row - b.row),
    };
  },
});
