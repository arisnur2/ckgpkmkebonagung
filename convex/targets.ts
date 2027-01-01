import { mutationGeneric, queryGeneric } from 'convex/server';
import { v } from 'convex/values';
import { assertAdmin, requireSessionUser } from './lib/auth.ts';
import { DESA_SET } from './lib/constants.ts';

export const list = queryGeneric({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    await requireSessionUser(ctx, args.token);
    const rows = await ctx.db.query('villageTargets').collect();
    return rows
      .sort((a, b) => a.desa.localeCompare(b.desa))
      .map((r) => ({
        desa: r.desa,
        tahun: r.tahun,
        targetMasyarakat: r.targetMasyarakat,
        targetInstansi: r.targetInstansi,
        targetSekolah: r.targetSekolah,
        targetPondok: r.targetPondok,
      }));
  },
});

export const update = mutationGeneric({
  args: {
    token: v.string(),
    desa: v.string(),
    targetMasyarakat: v.number(),
    targetInstansi: v.number(),
    targetSekolah: v.number(),
    targetPondok: v.number(),
    tahun: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { user } = await requireSessionUser(ctx, args.token);
    assertAdmin(user);
    if (!DESA_SET.has(args.desa)) {
      throw new Error('Nama desa tidak valid.');
    }
    const tahun = args.tahun || new Date().getFullYear();
    const payload = {
      desa: args.desa,
      tahun,
      targetMasyarakat: Math.max(0, Math.round(args.targetMasyarakat)),
      targetInstansi: Math.max(0, Math.round(args.targetInstansi)),
      targetSekolah: Math.max(0, Math.round(args.targetSekolah)),
      targetPondok: Math.max(0, Math.round(args.targetPondok)),
    };

    const existing = await ctx.db
      .query('villageTargets')
      .withIndex('by_desa', (q) => q.eq('desa', args.desa))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, payload);
    } else {
      await ctx.db.insert('villageTargets', payload);
    }
    return payload;
  },
});
