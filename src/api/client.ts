import { ConvexHttpClient } from 'convex/browser';
import { makeFunctionReference } from 'convex/server';
import type {
  BulkAgendaImportResult,
  BulkAgendaRow,
  BulkEmployeeRow,
  BulkImportResult,
  CkgActivity,
  CkgAgenda,
  CkgCategory,
  MasyarakatPlaceType,
  PublicSummary,
  PublicUser,
  UserRole,
  VillageTarget,
} from '../types.ts';

// Keep auth token strictly in memory (never localStorage/sessionStorage)
let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  inMemoryToken = token;
}

const CONVEX_URL = String(import.meta.env.VITE_CONVEX_URL || '').trim();
export const IS_CONVEX_ENABLED = CONVEX_URL.length > 0;

const convexClient = IS_CONVEX_ENABLED ? new ConvexHttpClient(CONVEX_URL) : null;

// Typed Convex function references (no _generated stubs required)
const fn = {
  publicSummary: makeFunctionReference<'query'>('publicSummary:get'),
  login: makeFunctionReference<'action'>('auth:login'),
  logout: makeFunctionReference<'mutation'>('auth:logout'),
  me: makeFunctionReference<'query'>('auth:me'),
  activitiesList: makeFunctionReference<'query'>('activities:list'),
  activitiesCreate: makeFunctionReference<'mutation'>('activities:create'),
  activitiesUpdate: makeFunctionReference<'mutation'>('activities:update'),
  activitiesRemove: makeFunctionReference<'mutation'>('activities:remove'),
  agendasList: makeFunctionReference<'query'>('agendas:list'),
  agendasCreate: makeFunctionReference<'mutation'>('agendas:create'),
  agendasUpdate: makeFunctionReference<'mutation'>('agendas:update'),
  agendasRemove: makeFunctionReference<'mutation'>('agendas:remove'),
  agendasBulkImport: makeFunctionReference<'mutation'>('agendas:bulkImport'),
  agendasComplete: makeFunctionReference<'mutation'>('agendas:complete'),
  targetsList: makeFunctionReference<'query'>('targets:list'),
  targetsUpdate: makeFunctionReference<'mutation'>('targets:update'),
  employeesList: makeFunctionReference<'query'>('employees:list'),
  employeesCreate: makeFunctionReference<'action'>('employees:create'),
  employeesUpdate: makeFunctionReference<'action'>('employees:update'),
  employeesRemove: makeFunctionReference<'mutation'>('employees:remove'),
  employeesBulkImport: makeFunctionReference<'action'>('employees:bulkImport'),
};

function requireToken(): string {
  if (!inMemoryToken) {
    throw new Error('Silakan login terlebih dahulu.');
  }
  return inMemoryToken;
}

function cleanConvexError(err: unknown): Error {
  const raw = err instanceof Error ? err.message : 'Permintaan gagal.';
  // Convex wraps handler errors with a request/stack prefix; extract clean message when present
  const match = raw.match(/Uncaught Error:\s*(.+?)(?:\n|at |$)/);
  return new Error(match ? match[1].trim() : raw);
}

async function runConvex<T>(promise: Promise<unknown>): Promise<T> {
  try {
    return (await promise) as T;
  } catch (err) {
    throw cleanConvexError(err);
  }
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'SIM-CKG');
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error((data as { error?: string }).error || `Permintaan gagal (${res.status})`);
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }
  return data as T;
}

export const api = {
  // Public aggregate summary (no auth required)
  getPublicSummary: async (): Promise<PublicSummary> => {
    if (convexClient) {
      return runConvex<PublicSummary>(convexClient.query(fn.publicSummary, {}));
    }
    return apiFetch<PublicSummary>('/api/public/summary');
  },

  // Auth
  login: async (identifier: string, password: string): Promise<{ token: string; user: PublicUser }> => {
    if (convexClient) {
      const data = await runConvex<{ token: string; user: PublicUser }>(
        convexClient.action(fn.login, { identifier, password }),
      );
      setAuthToken(data.token);
      return data;
    }
    const data = await apiFetch<{ token: string; user: PublicUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    setAuthToken(data.token);
    return data;
  },

  logout: async (): Promise<void> => {
    if (convexClient) {
      try {
        if (inMemoryToken) {
          await convexClient.mutation(fn.logout, { token: inMemoryToken });
        }
      } finally {
        setAuthToken(null);
      }
      return;
    }
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } finally {
      setAuthToken(null);
    }
  },

  me: async (): Promise<PublicUser> => {
    if (convexClient) {
      return runConvex<PublicUser>(convexClient.query(fn.me, { token: requireToken() }));
    }
    const data = await apiFetch<{ user: PublicUser }>('/api/auth/me');
    return data.user;
  },

  // Activities
  getActivities: async (params?: {
    kategori?: string;
    desa?: string;
    startDate?: string;
    endDate?: string;
    q?: string;
  }): Promise<CkgActivity[]> => {
    if (convexClient) {
      return runConvex<CkgActivity[]>(
        convexClient.query(fn.activitiesList, {
          token: requireToken(),
          kategori: params?.kategori,
          desa: params?.desa,
          startDate: params?.startDate,
          endDate: params?.endDate,
          q: params?.q,
        }),
      );
    }
    const qs = new URLSearchParams();
    if (params?.kategori) qs.set('kategori', params.kategori);
    if (params?.desa) qs.set('desa', params.desa);
    if (params?.startDate) qs.set('startDate', params.startDate);
    if (params?.endDate) qs.set('endDate', params.endDate);
    if (params?.q) qs.set('q', params.q);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const data = await apiFetch<{ activities: CkgActivity[] }>(`/api/activities${suffix}`);
    return data.activities;
  },

  createActivity: async (payload: {
    kategori: CkgCategory;
    tanggal: string;
    desa: string;
    tempatMasyarakatType?: MasyarakatPlaceType | null;
    tempatMasyarakatCustom?: string | null;
    tempatInstansi?: string | null;
    namaSekolah?: string | null;
    alamatSekolah?: string | null;
    jenjangSekolah?: string | null;
    namaPondok?: string | null;
    alamatPondok?: string | null;
    sasaran: number;
    pesertaHadir: number;
    petugasCkg: string;
    catatan?: string;
  }): Promise<CkgActivity> => {
    if (convexClient) {
      return runConvex<CkgActivity>(
        convexClient.mutation(fn.activitiesCreate, { token: requireToken(), ...payload }),
      );
    }
    const data = await apiFetch<{ activity: CkgActivity }>('/api/activities', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return data.activity;
  },

  updateActivity: async (
    id: string,
    payload: {
      kategori: CkgCategory;
      tanggal: string;
      desa: string;
      tempatMasyarakatType?: MasyarakatPlaceType | null;
      tempatMasyarakatCustom?: string | null;
      tempatInstansi?: string | null;
      namaSekolah?: string | null;
      alamatSekolah?: string | null;
      jenjangSekolah?: string | null;
      namaPondok?: string | null;
      alamatPondok?: string | null;
      sasaran: number;
      pesertaHadir: number;
      petugasCkg: string;
      catatan?: string;
    },
  ): Promise<CkgActivity> => {
    if (convexClient) {
      return runConvex<CkgActivity>(
        convexClient.mutation(fn.activitiesUpdate, { token: requireToken(), id, ...payload }),
      );
    }
    const data = await apiFetch<{ activity: CkgActivity }>(`/api/activities/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return data.activity;
  },

  deleteActivity: async (id: string): Promise<void> => {
    if (convexClient) {
      await runConvex(convexClient.mutation(fn.activitiesRemove, { token: requireToken(), id }));
      return;
    }
    await apiFetch(`/api/activities/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  // Agendas
  getAgendas: async (): Promise<CkgAgenda[]> => {
    if (convexClient) {
      return runConvex<CkgAgenda[]>(convexClient.query(fn.agendasList, { token: requireToken() }));
    }
    const data = await apiFetch<{ agendas: CkgAgenda[] }>('/api/agendas');
    return data.agendas;
  },

  createAgenda: async (
    payload: Omit<CkgAgenda, 'id' | 'linkedActivityId' | 'createdByUserId' | 'createdAt' | 'updatedAt'>,
  ): Promise<CkgAgenda> => {
    if (convexClient) {
      return runConvex<CkgAgenda>(
        convexClient.mutation(fn.agendasCreate, { token: requireToken(), ...payload }),
      );
    }
    const data = await apiFetch<{ agenda: CkgAgenda }>('/api/agendas', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return data.agenda;
  },

  updateAgenda: async (
    id: string,
    payload: Omit<CkgAgenda, 'id' | 'linkedActivityId' | 'createdByUserId' | 'createdAt' | 'updatedAt'>,
  ): Promise<CkgAgenda> => {
    if (convexClient) {
      return runConvex<CkgAgenda>(
        convexClient.mutation(fn.agendasUpdate, { token: requireToken(), id, ...payload }),
      );
    }
    const data = await apiFetch<{ agenda: CkgAgenda }>(`/api/agendas/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return data.agenda;
  },

  deleteAgenda: async (id: string): Promise<void> => {
    if (convexClient) {
      await runConvex(convexClient.mutation(fn.agendasRemove, { token: requireToken(), id }));
      return;
    }
    await apiFetch(`/api/agendas/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  bulkImportAgendas: async (rows: BulkAgendaRow[]): Promise<BulkAgendaImportResult> => {
    if (convexClient) {
      return runConvex<BulkAgendaImportResult>(
        convexClient.mutation(fn.agendasBulkImport, { token: requireToken(), rows }),
      );
    }
    return apiFetch<BulkAgendaImportResult>('/api/agendas/bulk-import', {
      method: 'POST',
      body: JSON.stringify({ rows }),
    });
  },

  completeAgenda: async (
    id: string,
    payload: {
      tempatMasyarakatType?: MasyarakatPlaceType | null;
      tempatMasyarakatCustom?: string | null;
      sasaran: number;
      pesertaHadir: number;
      petugasCkg: string;
      catatan?: string;
    },
  ): Promise<{ agenda: CkgAgenda; activity: CkgActivity }> => {
    if (convexClient) {
      return runConvex<{ agenda: CkgAgenda; activity: CkgActivity }>(
        convexClient.mutation(fn.agendasComplete, { token: requireToken(), id, ...payload }),
      );
    }
    return apiFetch(`/api/agendas/${encodeURIComponent(id)}/complete`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Targets
  getTargets: async (): Promise<VillageTarget[]> => {
    if (convexClient) {
      return runConvex<VillageTarget[]>(convexClient.query(fn.targetsList, { token: requireToken() }));
    }
    const data = await apiFetch<{ targets: VillageTarget[] }>('/api/targets');
    return data.targets;
  },

  updateTarget: async (
    desa: string,
    payload: {
      targetMasyarakat: number;
      targetInstansi: number;
      targetSekolah: number;
      targetPondok: number;
      tahun?: number;
    },
  ): Promise<VillageTarget> => {
    if (convexClient) {
      return runConvex<VillageTarget>(
        convexClient.mutation(fn.targetsUpdate, { token: requireToken(), desa, ...payload }),
      );
    }
    const data = await apiFetch<{ target: VillageTarget }>(`/api/targets/${encodeURIComponent(desa)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return data.target;
  },

  // Employees (Admin)
  getEmployees: async (): Promise<PublicUser[]> => {
    if (convexClient) {
      return runConvex<PublicUser[]>(convexClient.query(fn.employeesList, { token: requireToken() }));
    }
    const data = await apiFetch<{ employees: PublicUser[] }>('/api/employees');
    return data.employees;
  },

  createEmployee: async (payload: {
    nama: string;
    userId: string;
    password: string;
    jabatan?: string;
    unit?: string;
    role: UserRole;
    status: 'Aktif' | 'Nonaktif';
  }): Promise<PublicUser> => {
    if (convexClient) {
      return runConvex<PublicUser>(
        convexClient.action(fn.employeesCreate, { token: requireToken(), ...payload }),
      );
    }
    const data = await apiFetch<{ employee: PublicUser }>('/api/employees', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return data.employee;
  },

  updateEmployee: async (
    id: string,
    payload: {
      nama: string;
      userId: string;
      password?: string;
      jabatan?: string;
      unit?: string;
      role: UserRole;
      status: 'Aktif' | 'Nonaktif';
    },
  ): Promise<PublicUser> => {
    if (convexClient) {
      return runConvex<PublicUser>(
        convexClient.action(fn.employeesUpdate, { token: requireToken(), id, ...payload }),
      );
    }
    const data = await apiFetch<{ employee: PublicUser }>(`/api/employees/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return data.employee;
  },

  deleteEmployee: async (id: string): Promise<void> => {
    if (convexClient) {
      await runConvex(convexClient.mutation(fn.employeesRemove, { token: requireToken(), id }));
      return;
    }
    await apiFetch(`/api/employees/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  bulkImportEmployees: async (
    rows: BulkEmployeeRow[],
    updateExisting: boolean,
  ): Promise<BulkImportResult> => {
    if (convexClient) {
      return runConvex<BulkImportResult>(
        convexClient.action(fn.employeesBulkImport, {
          token: requireToken(),
          rows,
          updateExisting,
        }),
      );
    }
    return apiFetch<BulkImportResult>('/api/employees/bulk-import', {
      method: 'POST',
      body: JSON.stringify({ rows, updateExisting }),
    });
  },
};
