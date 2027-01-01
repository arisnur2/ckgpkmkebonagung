import {
  actionGeneric,
  internalMutationGeneric,
  internalQueryGeneric,
  makeFunctionReference,
  mutationGeneric,
  queryGeneric,
} from 'convex/server';
import { v } from 'convex/values';
import { requireSessionUser } from './lib/auth.ts';
import {
  SESSION_TTL_MS,
  normalizeUserId,
  toPublicUser,
} from './lib/constants.ts';
import { generateRandomToken, sha256Hex, verifyPassword } from './lib/crypto.ts';

const getUserByUserIdRef = makeFunctionReference<'query'>('auth:getUserByUserId');
const insertSessionRef = makeFunctionReference<'mutation'>('auth:insertSession');

export const getUserByUserId = internalQueryGeneric({
  args: { userId: v.string() },
  handler: async (ctx, args) => {
    return ctx.db
      .query('users')
      .withIndex('by_userId', (q) => q.eq('userId', args.userId))
      .first();
  },
});

export const insertSession = internalMutationGeneric({
  args: {
    tokenHash: v.string(),
    userId: v.string(),
    expiresAt: v.number(),
    createdAt: v.string(),
  },
  handler: async (ctx, args) => {
    const nowMs = Date.now();
    const expired = await ctx.db
      .query('sessions')
      .withIndex('by_expiresAt', (q) => q.lt('expiresAt', nowMs))
      .collect();
    for (const s of expired) {
      await ctx.db.delete(s._id);
    }
    await ctx.db.insert('sessions', {
      tokenHash: args.tokenHash,
      userId: args.userId,
      expiresAt: args.expiresAt,
      createdAt: args.createdAt,
    });
  },
});

export const login = actionGeneric({
  args: {
    identifier: v.string(),
    password: v.string(),
  },
  handler: async (ctx, args): Promise<{ token: string; user: ReturnType<typeof toPublicUser> }> => {
    const identifier = normalizeUserId(args.identifier);
    if (!identifier || !args.password) {
      throw new Error('User ID / Email dan Password wajib diisi.');
    }

    const user = (await ctx.runQuery(getUserByUserIdRef, { userId: identifier })) as any;
    if (!user) {
      throw new Error('User ID / Email atau password tidak sesuai.');
    }

    const ok = await verifyPassword(args.password, user.passwordHash, user.passwordSalt);
    if (!ok) {
      throw new Error('User ID / Email atau password tidak sesuai.');
    }

    if (user.status !== 'Aktif') {
      throw new Error('Akun ini berstatus Nonaktif. Hubungi Admin Tata Usaha.');
    }

    const rawToken = generateRandomToken(32);
    const tokenHash = await sha256Hex(rawToken);
    const nowMs = Date.now();

    await ctx.runMutation(insertSessionRef, {
      tokenHash,
      userId: user.userId,
      expiresAt: nowMs + SESSION_TTL_MS,
      createdAt: new Date(nowMs).toISOString(),
    });

    return {
      token: rawToken,
      user: toPublicUser(user),
    };
  },
});

export const logout = mutationGeneric({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const clean = args.token.trim();
    if (!clean) return { ok: true };
    const tokenHash = await sha256Hex(clean);
    const session = await ctx.db
      .query('sessions')
      .withIndex('by_tokenHash', (q) => q.eq('tokenHash', tokenHash))
      .first();
    if (session) {
      await ctx.db.delete(session._id);
    }
    return { ok: true };
  },
});

export const me = queryGeneric({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const { user } = await requireSessionUser(ctx, args.token);
    return toPublicUser(user);
  },
});
