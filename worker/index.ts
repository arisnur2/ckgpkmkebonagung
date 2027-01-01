/**
 * Cloudflare Worker API Backend untuk SIM-CKG Puskesmas Kebonagung Pacitan.
 * Menggunakan Cloudflare D1 (SQLite) dengan parameterized queries dan Web Crypto PBKDF2-SHA256.
 */

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean; meta: { changes: number } }>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<unknown[]>;
}

interface AssetFetcher {
  fetch(request: Request): Promise<Response>;
}

interface Env {
  DB: D1Database;
  ASSETS: AssetFetcher;
  SESSION_SECRET?: string;
  SEED_ADMIN_USER?: string;
  SEED_ADMIN_PASSWORD?: string;
  SEED_PJ_USER?: string;
  SEED_PJ_PASSWORD?: string;
  SEED_STAFF_USER?: string;
  SEED_STAFF_PASSWORD?: string;
}

const SESSION_COOKIE = 'ckg_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7;

const DESA_LIST = [
  'Banjarjo', 'Gawang', 'Kalipelus', 'Karanganyar',
  'Karangnongko', 'Katipugal', 'Kebonagung', 'Klesem',
  'Mantren', 'Plumbungan', 'Purwoasri', 'Sidomulyo',
];

const DESA_SET = new Set(DESA_LIST);

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

async function hashPassword(password: string, existingSalt?: string): Promise<{ hash: string; salt: string }> {
  const saltBytes = existingSalt
    ? fromHex(existingSalt)
    : crypto.getRandomValues(new Uint8Array(16));
  const saltHex = existingSalt || toHex(saltBytes.buffer as ArrayBuffer);

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes as BufferSource, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    256,
  );
  return { hash: toHex(derived), salt: saltHex };
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function hashToken(rawToken: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(rawToken));
  return toHex(sig);
}

function jsonResponse(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      ...(extraHeaders || {}),
    },
  });
}

function getCookie(request: Request, name: string): string | null {
  const header = request.headers.get('Cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

function normalizeRole(raw: unknown): 'admin' | 'pj_ckg' | 'karyawan' {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'admin') return 'admin';
  if (s === 'pj_ckg' || s === 'pjckg' || s === 'pj ckg' || s === 'pj') return 'pj_ckg';
  return 'karyawan';
}

function mapUserRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    nama: String(row.nama),
    userId: String(row.user_id),
    role: normalizeRole(row.role),
    jabatan: String(row.jabatan || ''),
    unit: String(row.unit || ''),
    status: row.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapActivityRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    kategori: String(row.kategori),
    tanggal: String(row.tanggal),
    desa: String(row.desa),
    tempatMasyarakatType: row.tempat_masyarakat_type || null,
    tempatMasyarakatCustom: row.tempat_masyarakat_custom || null,
    tempatInstansi: row.tempat_instansi || null,
    namaSekolah: row.nama_sekolah || null,
    alamatSekolah: row.alamat_sekolah || null,
    jenjangSekolah: row.jenjang_sekolah || null,
    namaPondok: row.nama_pondok || null,
    alamatPondok: row.alamat_pondok || null,
    sasaran: Number(row.sasaran || 0),
    pesertaHadir: Number(row.peserta_hadir || 0),
    petugasCkg: String(row.petugas_ckg || ''),
    catatan: String(row.catatan || ''),
    createdByUserId: String(row.created_by_user_id || ''),
    createdByName: String(row.created_by_name || ''),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapAgendaRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    judul: String(row.judul),
    kategori: String(row.kategori),
    tanggal: String(row.tanggal),
    waktuMulai: String(row.waktu_mulai || '08:00'),
    waktuSelesai: String(row.waktu_selesai || '12:00'),
    desa: String(row.desa),
    tempat: String(row.tempat),
    namaInstansi: row.nama_instansi || null,
    namaSekolah: row.nama_sekolah || null,
    namaPondok: row.nama_pondok || null,
    alamat: String(row.alamat || ''),
    estimasiSasaran: Number(row.estimasi_sasaran || 0),
    petugasRencana: String(row.petugas_rencana || ''),
    status: String(row.status || 'Terjadwal'),
    keterangan: String(row.keterangan || ''),
    linkedActivityId: row.linked_activity_id || null,
    createdByUserId: String(row.created_by_user_id || ''),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

async function ensureBootstrapUsers(env: Env) {
  const countRow = await env.DB.prepare('SELECT COUNT(*) as total FROM users').first<{ total: number }>();
  if ((countRow?.total || 0) > 0) return;

  const adminUser = (env.SEED_ADMIN_USER || 'kebonagung.tu@gmail.com').trim().toLowerCase();
  const adminPass = env.SEED_ADMIN_PASSWORD;
  const pjUser = (env.SEED_PJ_USER || 'pjckg').trim().toLowerCase();
  const pjPass = env.SEED_PJ_PASSWORD;
  const staffUser = (env.SEED_STAFF_USER || 'ckgpkm').trim().toLowerCase();
  const staffPass = env.SEED_STAFF_PASSWORD;

  const now = new Date().toISOString();
  const stmts: D1PreparedStatement[] = [];

  if (adminPass) {
    const h = await hashPassword(adminPass);
    stmts.push(
      env.DB.prepare(
        `INSERT OR IGNORE INTO users (id, nama, user_id, password_hash, password_salt, role, jabatan, unit, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'admin', 'Admin Tata Usaha', 'Tata Usaha', 'Aktif', ?, ?)`,
      ).bind('usr-admin-1', 'Admin TU Puskesmas Kebonagung', adminUser, h.hash, h.salt, now, now),
    );
  }
  if (pjPass) {
    const h = await hashPassword(pjPass);
    stmts.push(
      env.DB.prepare(
        `INSERT OR IGNORE INTO users (id, nama, user_id, password_hash, password_salt, role, jabatan, unit, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'pj_ckg', 'Penanggung Jawab CKG', 'Promosi Kesehatan & PTM', 'Aktif', ?, ?)`,
      ).bind('usr-pj-1', 'PJ CKG Puskesmas Kebonagung', pjUser, h.hash, h.salt, now, now),
    );
  }
  if (staffPass) {
    const h = await hashPassword(staffPass);
    stmts.push(
      env.DB.prepare(
        `INSERT OR IGNORE INTO users (id, nama, user_id, password_hash, password_salt, role, jabatan, unit, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'karyawan', 'Petugas Lapangan CKG', 'Promosi Kesehatan', 'Aktif', ?, ?)`,
      ).bind('usr-staff-1', 'Tim Petugas CKG Puskesmas', staffUser, h.hash, h.salt, now, now),
    );
  }
  if (stmts.length > 0) {
    await env.DB.batch(stmts);
  }
}

async function getSessionUser(request: Request, env: Env) {
  const auth = request.headers.get('Authorization');
  let token: string | null = null;
  if (auth && auth.startsWith('Bearer ')) {
    token = auth.slice(7).trim();
  } else {
    token = getCookie(request, SESSION_COOKIE);
  }
  if (!token) return null;

  const secret = env.SESSION_SECRET || 'fallback-set-wrangler-secret';
  const tokenHash = await hashToken(token, secret);
  const nowMs = Date.now();
  const row = await env.DB.prepare(
    `SELECT u.* FROM sessions s
     INNER JOIN users u ON u.user_id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'Aktif'`,
  )
    .bind(tokenHash, nowMs)
    .first<Record<string, unknown>>();

  return row ? { user: row, tokenHash } : null;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    await ensureBootstrapUsers(env);
    const method = request.method.toUpperCase();
    const path = url.pathname;
    const secret = env.SESSION_SECRET || 'fallback-set-wrangler-secret';

    // LOGIN
    if (path === '/api/auth/login' && method === 'POST') {
      const body = (await request.json().catch(() => ({}))) as { identifier?: string; password?: string };
      const identifier = String(body.identifier || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!identifier || !password) {
        return jsonResponse({ error: 'User ID / Email dan Password wajib diisi.' }, 400);
      }
      const user = await env.DB.prepare('SELECT * FROM users WHERE LOWER(user_id) = ?')
        .bind(identifier)
        .first<Record<string, unknown>>();
      if (!user) {
        return jsonResponse({ error: 'User ID / Email atau password tidak sesuai.' }, 401);
      }
      const check = await hashPassword(password, String(user.password_salt));
      if (!timingSafeEqualHex(check.hash, String(user.password_hash))) {
        return jsonResponse({ error: 'User ID / Email atau password tidak sesuai.' }, 401);
      }
      if (user.status !== 'Aktif') {
        return jsonResponse({ error: 'Akun berstatus Nonaktif.' }, 403);
      }

      const rawBytes = crypto.getRandomValues(new Uint8Array(32));
      const rawToken = toHex(rawBytes.buffer as ArrayBuffer);
      const tokenHash = await hashToken(rawToken, secret);
      const nowMs = Date.now();
      await env.DB.prepare(
        'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
      )
        .bind(tokenHash, String(user.user_id), nowMs + SESSION_TTL_MS, new Date(nowMs).toISOString())
        .run();

      const cookie = `${SESSION_COOKIE}=${encodeURIComponent(rawToken)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`;
      return jsonResponse({ token: rawToken, user: mapUserRow(user) }, 200, { 'Set-Cookie': cookie });
    }

    // LOGOUT
    if (path === '/api/auth/logout' && method === 'POST') {
      const auth = await getSessionUser(request, env);
      if (auth) {
        await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(auth.tokenHash).run();
      }
      return jsonResponse({ ok: true }, 200, {
        'Set-Cookie': `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`,
      });
    }

    // PUBLIC SUMMARY (aggregate only, no personal/auth data)
    if (path === '/api/public/summary' && method === 'GET') {
      const { results: tgtRows } = await env.DB.prepare(
        'SELECT tahun, target_masyarakat, target_instansi, target_sekolah, target_pondok FROM village_targets',
      ).all();
      const { results: actRows } = await env.DB.prepare(
        'SELECT kategori, desa, peserta_hadir FROM activities',
      ).all();
      const tahun = Number(tgtRows[0]?.tahun || new Date().getFullYear());
      const tSum = { masyarakat: 0, instansi: 0, sekolah: 0, pondok: 0 };
      for (const r of tgtRows) {
        tSum.masyarakat += Number(r.target_masyarakat || 0);
        tSum.instansi += Number(r.target_instansi || 0);
        tSum.sekolah += Number(r.target_sekolah || 0);
        tSum.pondok += Number(r.target_pondok || 0);
      }
      const totalTarget = tSum.masyarakat + tSum.instansi + tSum.sekolah + tSum.pondok;
      const hadirMap = { masyarakat: 0, instansi: 0, sekolah: 0, pondok: 0 };
      const countMap = { masyarakat: 0, instansi: 0, sekolah: 0, pondok: 0 };
      const desaSet = new Set<string>();
      let totalHadir = 0;
      for (const a of actRows) {
        const k = String(a.kategori) as keyof typeof hadirMap;
        const h = Number(a.peserta_hadir || 0);
        totalHadir += h;
        desaSet.add(String(a.desa));
        if (k in hadirMap) {
          hadirMap[k] += h;
          countMap[k] += 1;
        }
      }
      const pct = totalTarget > 0 ? Math.round((totalHadir / totalTarget) * 1000) / 10 : 0;
      const labels: Record<keyof typeof hadirMap, string> = {
        masyarakat: 'CKG Masyarakat',
        instansi: 'CKG Instansi',
        sekolah: 'CKG Sekolah',
        pondok: 'CKG Pondok',
      };
      const categories = (['masyarakat', 'instansi', 'sekolah', 'pondok'] as const).map((key) => {
        const target = tSum[key];
        const hadir = hadirMap[key];
        return {
          key,
          label: labels[key],
          target,
          hadir,
          kegiatan: countMap[key],
          pct: target > 0 ? Math.round((hadir / target) * 1000) / 10 : 0,
        };
      });
      return jsonResponse({
        tahun,
        totalTarget,
        totalHadir,
        pct,
        totalKegiatan: actRows.length,
        desaAktif: desaSet.size,
        totalDesa: DESA_LIST.length,
        categories,
      });
    }

    // REQUIRE AUTH FOR ALL REMAINING ROUTES
    const session = await getSessionUser(request, env);
    if (!session) {
      return jsonResponse({ error: 'Silakan login terlebih dahulu.' }, 401);
    }
    const currentUser = mapUserRow(session.user);
    const canManage = currentUser.role === 'admin' || currentUser.role === 'pj_ckg';

    if (path === '/api/auth/me' && method === 'GET') {
      return jsonResponse({ user: currentUser });
    }

    // ACTIVITIES
    if (path === '/api/activities' && method === 'GET') {
      const { results } = await env.DB.prepare(
        'SELECT * FROM activities ORDER BY tanggal DESC, created_at DESC',
      ).all();
      return jsonResponse({ activities: results.map(mapActivityRow) });
    }

    if (path === '/api/activities' && method === 'POST') {
      const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const kategori = String(b.kategori || '');
      const desa = String(b.desa || '');
      if (!['masyarakat', 'instansi', 'sekolah', 'pondok'].includes(kategori) || !DESA_SET.has(desa)) {
        return jsonResponse({ error: 'Kategori atau desa tidak valid.' }, 400);
      }
      const id = `act-${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      await env.DB.prepare(
        `INSERT INTO activities (
          id, kategori, tanggal, desa, tempat_masyarakat_type, tempat_masyarakat_custom,
          tempat_instansi, nama_sekolah, alamat_sekolah, jenjang_sekolah, nama_pondok, alamat_pondok,
          sasaran, peserta_hadir, petugas_ckg, catatan,
          created_by_user_id, created_by_name, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          id,
          kategori,
          String(b.tanggal || ''),
          desa,
          b.tempatMasyarakatType || null,
          b.tempatMasyarakatCustom || null,
          b.tempatInstansi || null,
          b.namaSekolah || null,
          b.alamatSekolah || null,
          b.jenjangSekolah || null,
          b.namaPondok || null,
          b.alamatPondok || null,
          Number(b.sasaran || 0),
          Number(b.pesertaHadir || 0),
          String(b.petugasCkg || '').trim(),
          String(b.catatan || '').trim(),
          currentUser.userId,
          currentUser.nama,
          now,
          now,
        )
        .run();
      const row = await env.DB.prepare('SELECT * FROM activities WHERE id = ?').bind(id).first();
      return jsonResponse({ activity: row ? mapActivityRow(row) : null }, 201);
    }

    const actMatch = path.match(/^\/api\/activities\/([^/]+)$/);
    if (actMatch && method === 'PUT') {
      if (!canManage) {
        return jsonResponse({ error: 'Akses khusus Admin atau PJ CKG Puskesmas.' }, 403);
      }
      const id = decodeURIComponent(actMatch[1]);
      const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const now = new Date().toISOString();
      await env.DB.prepare(
        `UPDATE activities SET
          kategori = ?, tanggal = ?, desa = ?,
          tempat_masyarakat_type = ?, tempat_masyarakat_custom = ?,
          tempat_instansi = ?, nama_sekolah = ?, alamat_sekolah = ?, jenjang_sekolah = ?,
          nama_pondok = ?, alamat_pondok = ?,
          sasaran = ?, peserta_hadir = ?, petugas_ckg = ?, catatan = ?, updated_at = ?
         WHERE id = ?`,
      )
        .bind(
          String(b.kategori),
          String(b.tanggal),
          String(b.desa),
          b.tempatMasyarakatType || null,
          b.tempatMasyarakatCustom || null,
          b.tempatInstansi || null,
          b.namaSekolah || null,
          b.alamatSekolah || null,
          b.jenjangSekolah || null,
          b.namaPondok || null,
          b.alamatPondok || null,
          Number(b.sasaran || 0),
          Number(b.pesertaHadir || 0),
          String(b.petugasCkg || '').trim(),
          String(b.catatan || '').trim(),
          now,
          id,
        )
        .run();
      const row = await env.DB.prepare('SELECT * FROM activities WHERE id = ?').bind(id).first();
      return row ? jsonResponse({ activity: mapActivityRow(row) }) : jsonResponse({ error: 'Tidak ditemukan.' }, 404);
    }

    if (actMatch && method === 'DELETE') {
      if (!canManage) {
        return jsonResponse({ error: 'Akses khusus Admin atau PJ CKG Puskesmas.' }, 403);
      }
      const id = decodeURIComponent(actMatch[1]);
      await env.DB.prepare('DELETE FROM activities WHERE id = ?').bind(id).run();
      return jsonResponse({ ok: true });
    }

    // AGENDAS
    if (path === '/api/agendas' && method === 'GET') {
      const { results } = await env.DB.prepare('SELECT * FROM agendas ORDER BY tanggal ASC').all();
      return jsonResponse({ agendas: results.map(mapAgendaRow) });
    }

    if (path === '/api/agendas' && method === 'POST') {
      if (!canManage) {
        return jsonResponse({ error: 'Akses khusus Admin atau PJ CKG Puskesmas.' }, 403);
      }
      const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const id = `agd-${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      const kat = String(b.kategori || 'masyarakat');
      const namaInstansi = kat === 'instansi' ? String(b.namaInstansi || b.tempat || '').trim() : null;
      const namaSekolah = kat === 'sekolah' ? String(b.namaSekolah || b.tempat || '').trim() : null;
      const namaPondok = kat === 'pondok' ? String(b.namaPondok || b.tempat || '').trim() : null;
      const tempat =
        kat === 'instansi'
          ? namaInstansi || ''
          : kat === 'sekolah'
            ? namaSekolah || ''
            : kat === 'pondok'
              ? namaPondok || ''
              : String(b.tempat || '').trim();
      await env.DB.prepare(
        `INSERT INTO agendas (
          id, judul, kategori, tanggal, waktu_mulai, waktu_selesai, desa, tempat, nama_instansi, nama_sekolah, nama_pondok, alamat,
          estimasi_sasaran, petugas_rencana, status, keterangan, linked_activity_id,
          created_by_user_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
      )
        .bind(
          id,
          String(b.judul || ''),
          kat,
          String(b.tanggal || ''),
          String(b.waktuMulai || '08:00'),
          String(b.waktuSelesai || '12:00'),
          String(b.desa || 'Kebonagung'),
          tempat,
          namaInstansi,
          namaSekolah,
          namaPondok,
          String(b.alamat || ''),
          Number(b.estimasiSasaran || 0),
          String(b.petugasRencana || ''),
          String(b.status || 'Terjadwal'),
          String(b.keterangan || ''),
          currentUser.userId,
          now,
          now,
        )
        .run();
      const row = await env.DB.prepare('SELECT * FROM agendas WHERE id = ?').bind(id).first();
      return jsonResponse({ agenda: row ? mapAgendaRow(row) : null }, 201);
    }

    if (path === '/api/agendas/bulk-import' && method === 'POST') {
      if (!canManage) {
        return jsonResponse({ error: 'Akses khusus Admin atau PJ CKG Puskesmas.' }, 403);
      }
      const b = (await request.json().catch(() => ({}))) as { rows?: Array<Record<string, unknown>> };
      const rows = Array.isArray(b.rows) ? b.rows : [];
      const desaMap = new Map(DESA_LIST.map((d) => [d.toLowerCase(), d]));
      const now = new Date().toISOString();
      let inserted = 0;
      let skipped = 0;
      const errors: Array<{ row: number; judul: string; message: string }> = [];

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const judul = String(r.judul || '').trim();
        const tanggal = String(r.tanggal || '').trim();
        const rawTempat = String(r.tempat || '').trim();
        const rawInstansi = String(r.namaInstansi || '').trim();
        const rawSekolah = String(r.namaSekolah || '').trim();
        const rawPondok = String(r.namaPondok || '').trim();
        const desaKey = String(r.desa || '').trim().replace(/^desa\s+/i, '').toLowerCase();
        const desaMatched = desaMap.get(desaKey);
        const rawKat = String(r.kategori || 'masyarakat').toLowerCase();
        const kat = rawKat.includes('instansi')
          ? 'instansi'
          : rawKat.includes('pondok') || rawKat.includes('pesantren') || rawKat.includes('ponpes')
            ? 'pondok'
            : rawKat.includes('sekolah')
              ? 'sekolah'
              : 'masyarakat';
        const namaInstansi = kat === 'instansi' ? (rawInstansi || rawTempat) : null;
        const namaSekolah = kat === 'sekolah' ? (rawSekolah || rawTempat) : null;
        const namaPondok = kat === 'pondok' ? (rawPondok || rawTempat) : null;
        const tempat =
          kat === 'instansi'
            ? namaInstansi || rawTempat
            : kat === 'sekolah'
              ? namaSekolah || rawTempat
              : kat === 'pondok'
                ? namaPondok || rawTempat
                : rawTempat;
        if (!judul || !/^\d{4}-\d{2}-\d{2}$/.test(tanggal) || !desaMatched || !tempat) {
          errors.push({
            row: i + 2,
            judul: judul || '-',
            message: 'Judul, tanggal (YYYY-MM-DD), desa (12 desa), dan tempat/nama instansi/sekolah/pondok wajib valid.',
          });
          skipped++;
          continue;
        }
        await env.DB.prepare(
          `INSERT INTO agendas (
            id, judul, kategori, tanggal, waktu_mulai, waktu_selesai, desa, tempat, nama_instansi, nama_sekolah, nama_pondok, alamat,
            estimasi_sasaran, petugas_rencana, status, keterangan, linked_activity_id,
            created_by_user_id, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
        )
          .bind(
            `agd-${crypto.randomUUID().slice(0, 8)}`,
            judul,
            kat,
            tanggal,
            String(r.waktuMulai || '08:00'),
            String(r.waktuSelesai || '12:00'),
            desaMatched,
            tempat,
            namaInstansi,
            namaSekolah,
            namaPondok,
            String(r.alamat || ''),
            Number(r.estimasiSasaran || 0),
            String(r.petugasRencana || ''),
            String(r.status || 'Terjadwal'),
            String(r.keterangan || ''),
            currentUser.userId,
            now,
            now,
          )
          .run();
        inserted++;
      }
      return jsonResponse({ inserted, skipped, errors });
    }

    const agdCompleteMatch = path.match(/^\/api\/agendas\/([^/]+)\/complete$/);
    if (agdCompleteMatch && method === 'POST') {
      if (!canManage) {
        return jsonResponse({ error: 'Akses khusus Admin atau PJ CKG Puskesmas.' }, 403);
      }
      const agdId = decodeURIComponent(agdCompleteMatch[1]);
      const ag = await env.DB.prepare('SELECT * FROM agendas WHERE id = ?').bind(agdId).first();
      if (!ag) return jsonResponse({ error: 'Agenda tidak ditemukan.' }, 404);
      const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const actId = `act-${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      const kat = String(ag.kategori);
      await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO activities (
            id, kategori, tanggal, desa, tempat_masyarakat_type, tempat_masyarakat_custom,
            tempat_instansi, nama_sekolah, alamat_sekolah, jenjang_sekolah, nama_pondok, alamat_pondok,
            sasaran, peserta_hadir, petugas_ckg, catatan,
            created_by_user_id, created_by_name, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(
          actId,
          kat,
          String(ag.tanggal),
          String(ag.desa),
          kat === 'masyarakat' ? String(b.tempatMasyarakatType || 'ILP') : null,
          kat === 'masyarakat' ? String(b.tempatMasyarakatCustom || ag.tempat) : null,
          kat === 'instansi' ? String(ag.nama_instansi || ag.tempat) : null,
          kat === 'sekolah' ? String(ag.nama_sekolah || ag.tempat) : null,
          kat === 'sekolah' ? String(ag.alamat || `Desa ${ag.desa}, Kebonagung`) : null,
          kat === 'sekolah' ? 'SD/MI' : null,
          kat === 'pondok' ? String(ag.nama_pondok || ag.tempat) : null,
          kat === 'pondok' ? String(ag.alamat || `Desa ${ag.desa}, Kebonagung`) : null,
          Number(b.sasaran || 0),
          Number(b.pesertaHadir || 0),
          String(b.petugasCkg || ''),
          String(b.catatan || ag.keterangan || ''),
          currentUser.userId,
          currentUser.nama,
          now,
          now,
        ),
        env.DB.prepare(
          "UPDATE agendas SET status = 'Selesai', linked_activity_id = ?, updated_at = ? WHERE id = ?",
        ).bind(actId, now, agdId),
      ]);
      const updatedAg = await env.DB.prepare('SELECT * FROM agendas WHERE id = ?').bind(agdId).first();
      const createdAct = await env.DB.prepare('SELECT * FROM activities WHERE id = ?').bind(actId).first();
      return jsonResponse({
        agenda: updatedAg ? mapAgendaRow(updatedAg) : null,
        activity: createdAct ? mapActivityRow(createdAct) : null,
      });
    }

    const agdMatch = path.match(/^\/api\/agendas\/([^/]+)$/);
    if (agdMatch && method === 'PUT') {
      if (!canManage) {
        return jsonResponse({ error: 'Akses khusus Admin atau PJ CKG Puskesmas.' }, 403);
      }
      const id = decodeURIComponent(agdMatch[1]);
      const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const kat = String(b.kategori || 'masyarakat');
      const namaInstansi = kat === 'instansi' ? String(b.namaInstansi || b.tempat || '').trim() : null;
      const namaSekolah = kat === 'sekolah' ? String(b.namaSekolah || b.tempat || '').trim() : null;
      const namaPondok = kat === 'pondok' ? String(b.namaPondok || b.tempat || '').trim() : null;
      const tempat =
        kat === 'instansi'
          ? namaInstansi || ''
          : kat === 'sekolah'
            ? namaSekolah || ''
            : kat === 'pondok'
              ? namaPondok || ''
              : String(b.tempat || '').trim();
      await env.DB.prepare(
        `UPDATE agendas SET judul=?, kategori=?, tanggal=?, waktu_mulai=?, waktu_selesai=?,
         desa=?, tempat=?, nama_instansi=?, nama_sekolah=?, nama_pondok=?, alamat=?, estimasi_sasaran=?, petugas_rencana=?, status=?, keterangan=?, updated_at=?
         WHERE id=?`,
      )
        .bind(
          String(b.judul || ''),
          kat,
          String(b.tanggal || ''),
          String(b.waktuMulai || '08:00'),
          String(b.waktuSelesai || '12:00'),
          String(b.desa || 'Kebonagung'),
          tempat,
          namaInstansi,
          namaSekolah,
          namaPondok,
          String(b.alamat || ''),
          Number(b.estimasiSasaran || 0),
          String(b.petugasRencana || ''),
          String(b.status || 'Terjadwal'),
          String(b.keterangan || ''),
          new Date().toISOString(),
          id,
        )
        .run();
      const row = await env.DB.prepare('SELECT * FROM agendas WHERE id = ?').bind(id).first();
      return row ? jsonResponse({ agenda: mapAgendaRow(row) }) : jsonResponse({ error: 'Tidak ditemukan.' }, 404);
    }

    if (agdMatch && method === 'DELETE') {
      if (!canManage) {
        return jsonResponse({ error: 'Akses khusus Admin atau PJ CKG Puskesmas.' }, 403);
      }
      await env.DB.prepare('DELETE FROM agendas WHERE id = ?').bind(decodeURIComponent(agdMatch[1])).run();
      return jsonResponse({ ok: true });
    }

    // TARGETS
    if (path === '/api/targets' && method === 'GET') {
      const { results } = await env.DB.prepare('SELECT * FROM village_targets ORDER BY desa ASC').all();
      return jsonResponse({
        targets: results.map((r) => ({
          desa: String(r.desa),
          tahun: Number(r.tahun),
          targetMasyarakat: Number(r.target_masyarakat || 0),
          targetInstansi: Number(r.target_instansi || 0),
          targetSekolah: Number(r.target_sekolah || 0),
          targetPondok: Number(r.target_pondok || 0),
        })),
      });
    }

    const tgtMatch = path.match(/^\/api\/targets\/([^/]+)$/);
    if (tgtMatch && method === 'PUT') {
      if (currentUser.role !== 'admin') return jsonResponse({ error: 'Akses khusus Admin.' }, 403);
      const desa = decodeURIComponent(tgtMatch[1]);
      if (!DESA_SET.has(desa)) return jsonResponse({ error: 'Nama desa tidak valid.' }, 400);
      const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const tahun = Number(b.tahun || new Date().getFullYear());
      await env.DB.prepare(
        `INSERT INTO village_targets (desa, tahun, target_masyarakat, target_instansi, target_sekolah, target_pondok)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(desa) DO UPDATE SET
           tahun = excluded.tahun,
           target_masyarakat = excluded.target_masyarakat,
           target_instansi = excluded.target_instansi,
           target_sekolah = excluded.target_sekolah,
           target_pondok = excluded.target_pondok`,
      )
        .bind(
          desa,
          tahun,
          Number(b.targetMasyarakat || 0),
          Number(b.targetInstansi || 0),
          Number(b.targetSekolah || 0),
          Number(b.targetPondok || 0),
        )
        .run();
      return jsonResponse({
        target: {
          desa,
          tahun,
          targetMasyarakat: Number(b.targetMasyarakat || 0),
          targetInstansi: Number(b.targetInstansi || 0),
          targetSekolah: Number(b.targetSekolah || 0),
          targetPondok: Number(b.targetPondok || 0),
        },
      });
    }

    // EMPLOYEES (ADMIN ONLY)
    if (path.startsWith('/api/employees') && currentUser.role !== 'admin') {
      return jsonResponse({ error: 'Akses khusus Admin Tata Usaha.' }, 403);
    }

    if (path === '/api/employees' && method === 'GET') {
      const { results } = await env.DB.prepare('SELECT * FROM users ORDER BY role ASC, nama ASC').all();
      return jsonResponse({ employees: results.map(mapUserRow) });
    }

    if (path === '/api/employees' && method === 'POST') {
      const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const nama = String(b.nama || '').trim();
      const userId = String(b.userId || '').trim().toLowerCase();
      const password = String(b.password || '');
      if (!nama || userId.length < 3 || password.length < 4) {
        return jsonResponse({ error: 'Nama, User ID (min 3), dan Password (min 4) wajib diisi.' }, 400);
      }
      const h = await hashPassword(password);
      const id = `usr-${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      await env.DB.prepare(
        `INSERT INTO users (id, nama, user_id, password_hash, password_salt, role, jabatan, unit, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          id,
          nama,
          userId,
          h.hash,
          h.salt,
          normalizeRole(b.role),
          String(b.jabatan || ''),
          String(b.unit || ''),
          b.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
          now,
          now,
        )
        .run();
      const row = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
      return jsonResponse({ employee: row ? mapUserRow(row) : null }, 201);
    }

    if (path === '/api/employees/bulk-import' && method === 'POST') {
      const b = (await request.json().catch(() => ({}))) as {
        rows?: Array<Record<string, unknown>>;
        updateExisting?: boolean;
      };
      const rows = Array.isArray(b.rows) ? b.rows : [];
      const updateExisting = b.updateExisting !== false;
      const now = new Date().toISOString();
      let inserted = 0;
      let updated = 0;
      let skipped = 0;
      const errors: Array<{ row: number; userId: string; message: string }> = [];

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const nama = String(r.nama || '').trim();
        const userId = String(r.userId || '').trim().toLowerCase();
        const pass = String(r.password || '').trim();
        if (!nama || userId.length < 3) {
          errors.push({ row: i + 2, userId: userId || '-', message: 'Nama atau User ID tidak valid.' });
          skipped++;
          continue;
        }
        const existing = await env.DB.prepare('SELECT * FROM users WHERE LOWER(user_id) = ?')
          .bind(userId)
          .first<Record<string, unknown>>();
        if (existing) {
          if (!updateExisting) {
            skipped++;
            continue;
          }
          let hash = String(existing.password_hash);
          let salt = String(existing.password_salt);
          if (pass.length >= 4) {
            const h = await hashPassword(pass);
            hash = h.hash;
            salt = h.salt;
          }
          await env.DB.prepare(
            `UPDATE users SET nama=?, jabatan=?, unit=?, role=?, status=?, password_hash=?, password_salt=?, updated_at=? WHERE id=?`,
          )
            .bind(
              nama,
              String(r.jabatan || existing.jabatan || ''),
              String(r.unit || existing.unit || ''),
              r.role ? normalizeRole(r.role) : normalizeRole(existing.role),
              r.status === 'Nonaktif' ? 'Nonaktif' : String(existing.status || 'Aktif'),
              hash,
              salt,
              now,
              String(existing.id),
            )
            .run();
          updated++;
        } else {
          if (pass.length < 4) {
            errors.push({ row: i + 2, userId, message: 'Karyawan baru wajib mengisi Password (min 4).' });
            skipped++;
            continue;
          }
          const h = await hashPassword(pass);
          await env.DB.prepare(
            `INSERT INTO users (id, nama, user_id, password_hash, password_salt, role, jabatan, unit, status, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
            .bind(
              `usr-${crypto.randomUUID().slice(0, 8)}`,
              nama,
              userId,
              h.hash,
              h.salt,
              normalizeRole(r.role),
              String(r.jabatan || ''),
              String(r.unit || ''),
              r.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
              now,
              now,
            )
            .run();
          inserted++;
        }
      }
      return jsonResponse({ inserted, updated, skipped, errors });
    }

    const empMatch = path.match(/^\/api\/employees\/([^/]+)$/);
    if (empMatch && method === 'PUT') {
      const id = decodeURIComponent(empMatch[1]);
      const existing = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<Record<string, unknown>>();
      if (!existing) return jsonResponse({ error: 'Tidak ditemukan.' }, 404);
      const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const pass = String(b.password || '').trim();
      let hash = String(existing.password_hash);
      let salt = String(existing.password_salt);
      if (pass.length > 0) {
        if (pass.length < 4) return jsonResponse({ error: 'Password baru minimal 4 karakter.' }, 400);
        const h = await hashPassword(pass);
        hash = h.hash;
        salt = h.salt;
      }
      await env.DB.prepare(
        `UPDATE users SET nama=?, user_id=?, password_hash=?, password_salt=?, role=?, jabatan=?, unit=?, status=?, updated_at=? WHERE id=?`,
      )
        .bind(
          String(b.nama || existing.nama).trim(),
          String(b.userId || existing.user_id).trim().toLowerCase(),
          hash,
          salt,
          normalizeRole(b.role),
          String(b.jabatan || ''),
          String(b.unit || ''),
          b.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
          new Date().toISOString(),
          id,
        )
        .run();
      const row = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
      return jsonResponse({ employee: row ? mapUserRow(row) : null });
    }

    if (empMatch && method === 'DELETE') {
      const id = decodeURIComponent(empMatch[1]);
      if (id === currentUser.id) {
        return jsonResponse({ error: 'Tidak dapat menghapus akun sendiri.' }, 400);
      }
      await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(id).run();
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ error: 'Endpoint tidak ditemukan.' }, 404);
  },
};
