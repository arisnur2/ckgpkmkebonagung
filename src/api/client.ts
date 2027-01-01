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
  VillageTarget,
} from '../types.ts';

// Keep auth token strictly in memory (never localStorage/sessionStorage)
let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  inMemoryToken = token;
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
    return apiFetch<PublicSummary>('/api/public/summary');
  },

  // Auth
  login: async (identifier: string, password: string): Promise<{ token: string; user: PublicUser }> => {
    const data = await apiFetch<{ token: string; user: PublicUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    setAuthToken(data.token);
    return data;
  },

  logout: async (): Promise<void> => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } finally {
      setAuthToken(null);
    }
  },

  me: async (): Promise<PublicUser> => {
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
    const data = await apiFetch<{ activity: CkgActivity }>(`/api/activities/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return data.activity;
  },

  deleteActivity: async (id: string): Promise<void> => {
    await apiFetch(`/api/activities/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  // Agendas
  getAgendas: async (): Promise<CkgAgenda[]> => {
    const data = await apiFetch<{ agendas: CkgAgenda[] }>('/api/agendas');
    return data.agendas;
  },

  createAgenda: async (payload: Omit<CkgAgenda, 'id' | 'linkedActivityId' | 'createdByUserId' | 'createdAt' | 'updatedAt'>): Promise<CkgAgenda> => {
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
    const data = await apiFetch<{ agenda: CkgAgenda }>(`/api/agendas/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return data.agenda;
  },

  deleteAgenda: async (id: string): Promise<void> => {
    await apiFetch(`/api/agendas/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  bulkImportAgendas: async (rows: BulkAgendaRow[]): Promise<BulkAgendaImportResult> => {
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
    return apiFetch(`/api/agendas/${encodeURIComponent(id)}/complete`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Targets
  getTargets: async (): Promise<VillageTarget[]> => {
    const data = await apiFetch<{ targets: VillageTarget[] }>('/api/targets');
    return data.targets;
  },

  updateTarget: async (
    desa: string,
    payload: { targetMasyarakat: number; targetInstansi: number; targetSekolah: number; targetPondok: number; tahun?: number },
  ): Promise<VillageTarget> => {
    const data = await apiFetch<{ target: VillageTarget }>(`/api/targets/${encodeURIComponent(desa)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return data.target;
  },

  // Employees (Admin)
  getEmployees: async (): Promise<PublicUser[]> => {
    const data = await apiFetch<{ employees: PublicUser[] }>('/api/employees');
    return data.employees;
  },

  createEmployee: async (payload: {
    nama: string;
    userId: string;
    password: string;
    jabatan?: string;
    unit?: string;
    role: 'admin' | 'pj_ckg' | 'karyawan';
    status: 'Aktif' | 'Nonaktif';
  }): Promise<PublicUser> => {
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
      role: 'admin' | 'pj_ckg' | 'karyawan';
      status: 'Aktif' | 'Nonaktif';
    },
  ): Promise<PublicUser> => {
    const data = await apiFetch<{ employee: PublicUser }>(`/api/employees/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return data.employee;
  },

  deleteEmployee: async (id: string): Promise<void> => {
    await apiFetch(`/api/employees/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  bulkImportEmployees: async (
    rows: BulkEmployeeRow[],
    updateExisting: boolean,
  ): Promise<BulkImportResult> => {
    return apiFetch<BulkImportResult>('/api/employees/bulk-import', {
      method: 'POST',
      body: JSON.stringify({ rows, updateExisting }),
    });
  },
};
