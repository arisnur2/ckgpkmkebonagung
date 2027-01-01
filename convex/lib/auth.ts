import { sha256Hex } from './crypto.ts';
import type { ConvexUserRole } from './constants.ts';

export interface AuthedConvexUser {
  _id: any;
  nama: string;
  userId: string;
  passwordHash: string;
  passwordSalt: string;
  role: ConvexUserRole;
  jabatan: string;
  unit: string;
  status: 'Aktif' | 'Nonaktif';
  createdAt: string;
  updatedAt: string;
}

export async function requireSessionUser(
  ctx: { db: any },
  token: string,
): Promise<{ user: AuthedConvexUser; sessionId: any }> {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) {
    throw new Error('Silakan login terlebih dahulu.');
  }
  const tokenHash = await sha256Hex(cleanToken);
  const session = await ctx.db
    .query('sessions')
    .withIndex('by_tokenHash', (q: any) => q.eq('tokenHash', tokenHash))
    .first();

  if (!session || session.expiresAt <= Date.now()) {
    throw new Error('Sesi login telah berakhir. Silakan login kembali.');
  }

  const user = await ctx.db
    .query('users')
    .withIndex('by_userId', (q: any) => q.eq('userId', session.userId))
    .first();

  if (!user || user.status !== 'Aktif') {
    throw new Error('Akun tidak aktif atau tidak ditemukan.');
  }

  return { user: user as AuthedConvexUser, sessionId: session._id };
}

export function assertAdmin(user: AuthedConvexUser) {
  if (user.role !== 'admin') {
    throw new Error('Akses khusus Admin Tata Usaha Puskesmas.');
  }
}

export function assertManager(user: AuthedConvexUser) {
  if (user.role !== 'admin' && user.role !== 'pj_ckg') {
    throw new Error('Akses khusus Admin atau PJ CKG Puskesmas.');
  }
}
