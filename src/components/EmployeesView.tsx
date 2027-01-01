import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Plus,
  Search,
  Upload,
  Download,
  FileSpreadsheet,
  Pencil,
  Trash2,
  X,
  Eye,
  EyeOff,
} from 'lucide-react';
import { api } from '../api/client.ts';
import type { BulkEmployeeRow, BulkImportResult, PublicUser, UserRole } from '../types.ts';
import { ROLE_LABELS } from '../data/kebonagung.ts';

interface EmployeesViewProps {
  employees: PublicUser[];
  currentUser: PublicUser;
  onChanged: () => Promise<void>;
}

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function EmployeesView({ employees, currentUser, onChanged }: EmployeesViewProps) {
  const [searchQuery, setSearchQuery] = useState('');

  // Create / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PublicUser | null>(null);
  const [nama, setNama] = useState('');
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [jabatan, setJabatan] = useState('');
  const [unit, setUnit] = useState('');
  const [role, setRole] = useState<UserRole>('karyawan');
  const [status, setStatus] = useState<'Aktif' | 'Nonaktif'>('Aktif');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Bulk Import modal
  const [importOpen, setImportOpen] = useState(false);
  const [parsedRows, setParsedRows] = useState<BulkEmployeeRow[]>([]);
  const [fileName, setFileName] = useState('');
  const [updateExisting, setUpdateExisting] = useState(true);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<BulkImportResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Delete confirm
  const [confirmDelete, setConfirmDelete] = useState<PublicUser | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return employees.filter((u) => {
      if (!q) return true;
      return [u.nama, u.userId, u.jabatan, u.unit, u.role].join(' ').toLowerCase().includes(q);
    });
  }, [employees, searchQuery]);

  const openCreate = () => {
    setEditing(null);
    setNama('');
    setUserId('');
    setPassword('');
    setShowPass(false);
    setJabatan('');
    setUnit('');
    setRole('karyawan');
    setStatus('Aktif');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (u: PublicUser) => {
    setEditing(u);
    setNama(u.nama);
    setUserId(u.userId);
    setPassword('');
    setShowPass(false);
    setJabatan(u.jabatan);
    setUnit(u.unit);
    setRole(u.role);
    setStatus(u.status);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!nama.trim() || !userId.trim()) {
      setFormError('Nama dan User ID wajib diisi.');
      return;
    }
    if (!editing && password.trim().length < 4) {
      setFormError('Password minimal 4 karakter.');
      return;
    }
    if (editing && password.trim() && password.trim().length < 4) {
      setFormError('Password baru minimal 4 karakter.');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await api.updateEmployee(editing.id, {
          nama: nama.trim(),
          userId: userId.trim(),
          password: password.trim(),
          jabatan: jabatan.trim(),
          unit: unit.trim(),
          role,
          status,
        });
      } else {
        await api.createEmployee({
          nama: nama.trim(),
          userId: userId.trim(),
          password: password.trim(),
          jabatan: jabatan.trim(),
          unit: unit.trim(),
          role,
          status,
        });
      }
      await onChanged();
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan data karyawan.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await api.deleteEmployee(confirmDelete.id);
      await onChanged();
      setConfirmDelete(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menghapus karyawan.');
      setConfirmDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  // Download template with explicit Nama, User ID, Password columns
  const downloadTemplate = (format: 'xlsx' | 'csv') => {
    const sampleRows = [
      {
        Nama: 'dr. Rina Wijaya',
        'User ID': 'rina.dr',
        Password: 'Password123',
        Jabatan: 'Dokter Umum',
        Unit: 'Poli Umum',
        Role: 'karyawan',
        Status: 'Aktif',
      },
      {
        Nama: 'Agus Setiawan, A.Md.Kep',
        'User ID': 'agus.perawat',
        Password: 'Password123',
        Jabatan: 'Perawat',
        Unit: 'PTM & Lansia',
        Role: 'karyawan',
        Status: 'Aktif',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    ws['!cols'] = [
      { wch: 28 },
      { wch: 22 },
      { wch: 18 },
      { wch: 22 },
      { wch: 20 },
      { wch: 12 },
      { wch: 12 },
    ];
    if (format === 'xlsx') {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Template Pegawai');
      XLSX.writeFile(wb, 'Template_Import_Pegawai_CKG.xlsx');
    } else {
      const csv = XLSX.utils.sheet_to_csv(ws);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Template_Import_Pegawai_CKG.csv';
      link.click();
      URL.revokeObjectURL(url);
    }
  };

  // Export employee list including User ID & Password column (blank so admin fills only when resetting)
  const exportEmployees = () => {
    const rows = employees.map((u) => ({
      Nama: u.nama,
      'User ID': u.userId,
      Password: '', // Kosongkan jika tidak ingin mereset password saat diunggah ulang
      Jabatan: u.jabatan,
      Unit: u.unit,
      Role: u.role,
      Status: u.status,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 30 },
      { wch: 24 },
      { wch: 18 },
      { wch: 26 },
      { wch: 22 },
      { wch: 12 },
      { wch: 12 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data Pegawai');
    XLSX.writeFile(wb, `Data_Pegawai_CKG_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    setImportResult(null);
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) {
        setImportError('File spreadsheet kosong.');
        return;
      }
      const ws = wb.Sheets[firstSheet];
      const rawObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
      if (rawObjects.length === 0) {
        setImportError('Tidak ditemukan baris data di bawah header.');
        return;
      }

      const mapped: BulkEmployeeRow[] = rawObjects.map((obj) => {
        const entry: Record<string, string> = {};
        Object.entries(obj).forEach(([k, v]) => {
          entry[normalizeHeader(k)] = String(v ?? '').trim();
        });

        const namaVal = entry.nama || entry.namalengkap || entry.namapegawai || '';
        const userIdVal = entry.userid || entry.username || entry.email || entry.akun || '';
        const passwordVal = entry.password || entry.pass || entry.katasandi || '';
        const jabatanVal = entry.jabatan || '';
        const unitVal = entry.unit || entry.bagian || '';
        const rawRole = (entry.role || entry.peran || 'karyawan').toLowerCase().trim();
        const roleVal: UserRole =
          rawRole === 'admin'
            ? 'admin'
            : rawRole === 'pj_ckg' || rawRole === 'pjckg' || rawRole === 'pj ckg' || rawRole === 'pj'
              ? 'pj_ckg'
              : 'karyawan';
        const rawStatus = (entry.status || 'aktif').toLowerCase();
        const statusVal: 'Aktif' | 'Nonaktif' = rawStatus === 'nonaktif' ? 'Nonaktif' : 'Aktif';

        return {
          nama: namaVal,
          userId: userIdVal,
          password: passwordVal,
          jabatan: jabatanVal,
          unit: unitVal,
          role: roleVal,
          status: statusVal,
        };
      });

      setParsedRows(mapped);
    } catch {
      setImportError('Gagal membaca file. Pastikan format .xlsx, .xls, atau .csv valid.');
    }
  };

  const handleBulkImport = async () => {
    if (parsedRows.length === 0) return;
    setImporting(true);
    setImportError(null);
    try {
      const result = await api.bulkImportEmployees(parsedRows, updateExisting);
      setImportResult(result);
      await onChanged();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Gagal mengimpor data pegawai.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#14201C] tracking-tight">Data Karyawan</h1>
          <p className="text-sm text-[#5A6B65] mt-1">
            Kelola akun login pegawai menggunakan Nama, User ID, dan Password — termasuk unggah dan unduh massal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadTemplate('xlsx')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#CFD8D4] bg-white hover:bg-[#F5F7F6] text-xs font-medium text-[#14201C] whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Template Excel
          </button>
          <button
            type="button"
            onClick={exportEmployees}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#CFD8D4] bg-white hover:bg-[#F5F7F6] text-xs font-medium text-[#14201C] whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            Export Pegawai
          </button>
          <button
            type="button"
            onClick={() => {
              setParsedRows([]);
              setFileName('');
              setImportError(null);
              setImportResult(null);
              setImportOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#0F6B5B] bg-[#ECF5F2] hover:bg-[#D2E8E1] text-xs font-medium text-[#0B5447] whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Upload Banyak
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F6B5B] hover:bg-[#0B5447] text-xs font-medium text-white whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Tambah Karyawan
          </button>
        </div>
      </div>

      {/* Search & Count */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search
            className="w-3.5 h-3.5 text-[#6B7D76] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama, User ID, jabatan, unit..."
            className="h-9 w-full pl-8 pr-3 rounded-lg border border-[#CFD8D4] bg-white text-xs text-[#14201C] placeholder:text-[#8A9993] focus:border-[#0F6B5B] focus:outline-none"
          />
        </div>
        <p className="text-xs text-[#5A6B65] tabular-nums">
          Total <strong className="text-[#14201C]">{filtered.length}</strong> akun pegawai
        </p>
      </div>

      {/* Employees Table */}
      <div className="bg-white border border-[#E2E8E4] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#F8FAF9] border-b border-[#E2E8E4] text-left text-xs font-medium text-[#52635D]">
                <th className="py-3 pl-4 pr-3">Nama</th>
                <th className="py-3 px-3">User ID</th>
                <th className="py-3 px-3">Password</th>
                <th className="py-3 px-3">Jabatan</th>
                <th className="py-3 px-3">Unit</th>
                <th className="py-3 px-3">Role</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 pl-3 pr-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F0]">
              {filtered.map((u) => (
                <tr key={u.id} className="hover:bg-[#F8FAF9] transition-colors">
                  <td className="py-3 pl-4 pr-3 text-xs font-medium text-[#14201C]">{u.nama}</td>
                  <td className="py-3 px-3 text-xs font-mono text-[#14201C]">{u.userId}</td>
                  <td className="py-3 px-3 text-xs font-mono text-[#6B7D76]">
                    ••••••••
                  </td>
                  <td className="py-3 px-3 text-xs text-[#3C4F48]">{u.jabatan || '-'}</td>
                  <td className="py-3 px-3 text-xs text-[#52635D]">{u.unit || '-'}</td>
                  <td className="py-3 px-3 text-xs text-[#14201C]">
                    {ROLE_LABELS[u.role]}
                  </td>
                  <td
                    className={`py-3 px-3 text-xs font-medium ${
                      u.status === 'Aktif' ? 'text-emerald-800' : 'text-[#7A8C85]'
                    }`}
                  >
                    {u.status}
                  </td>
                  <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(u)}
                        title="Edit / Ubah Password"
                        aria-label="Edit karyawan"
                        className="p-1.5 rounded-md text-[#52635D] hover:text-[#0F6B5B] hover:bg-[#ECF5F2] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {u.id !== currentUser.id && (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(u)}
                          title="Hapus Karyawan"
                          aria-label="Hapus karyawan"
                          className="p-1.5 rounded-md text-[#52635D] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Employee Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B1B16]/45" role="dialog" aria-modal="true">
          <div className="bg-white border border-[#DCE4E0] rounded-xl w-full max-w-lg shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6ECE9]">
              <h2 className="text-base font-semibold text-[#14201C]">
                {editing ? 'Edit Data Karyawan' : 'Tambah Karyawan Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[#5A6B65] hover:bg-[#F1F5F3] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEmployee} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  placeholder="Contoh: dr. Rina Wijaya"
                  className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm focus:border-[#0F6B5B] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                    User ID (untuk Login)
                  </label>
                  <input
                    type="text"
                    required
                    value={userId}
                    onChange={(e) => setUserId(e.target.value)}
                    placeholder="Contoh: rina.dr"
                    className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm font-mono focus:border-[#0F6B5B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">
                    {editing ? 'Password Baru (opsional)' : 'Password (min. 4 karakter)'}
                  </label>
                  <div className="relative">
                    <input
                      type={showPass ? 'text' : 'password'}
                      required={!editing}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={editing ? 'Kosongkan jika tetap' : 'Masukkan password'}
                      className="w-full h-10 pl-3 pr-9 rounded-lg border border-[#CFD8D4] text-sm font-mono focus:border-[#0F6B5B] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((p) => !p)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#6B7D76]"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">Jabatan</label>
                  <input
                    type="text"
                    value={jabatan}
                    onChange={(e) => setJabatan(e.target.value)}
                    placeholder="Contoh: Bidan Desa"
                    className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm focus:border-[#0F6B5B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">Unit Kerja</label>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="Contoh: KIA / Kebidanan"
                    className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm focus:border-[#0F6B5B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">Role Akses</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm bg-white"
                  >
                    <option value="karyawan">Karyawan</option>
                    <option value="pj_ckg">PJ CKG</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#3C4F48] mb-1.5">Status Akun</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'Aktif' | 'Nonaktif')}
                    className="w-full h-10 px-3 rounded-lg border border-[#CFD8D4] text-sm bg-white"
                  >
                    <option value="Aktif">Aktif</option>
                    <option value="Nonaktif">Nonaktif</option>
                  </select>
                </div>
              </div>

              {formError && (
                <div role="alert" className="px-3.5 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-2.5 pt-2 border-t border-[#E6ECE9]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#CFD8D4] text-sm font-medium text-[#3C4F48] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#0F6B5B] hover:bg-[#0B5447] text-sm font-medium text-white cursor-pointer"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Karyawan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Upload Modal */}
      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B1B16]/45" role="dialog" aria-modal="true">
          <div className="bg-white border border-[#DCE4E0] rounded-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E6ECE9] sticky top-0 bg-white">
              <div>
                <h2 className="text-base font-semibold text-[#14201C]">
                  Upload Data Pegawai Banyak (Excel / CSV)
                </h2>
                <p className="text-xs text-[#64756F] mt-0.5">
                  Kolom wajib: Nama, User ID, Password (opsional: Jabatan, Unit, Role [admin/pj_ckg/karyawan], Status)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="p-1.5 rounded-lg text-[#5A6B65] hover:bg-[#F1F5F3] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-lg bg-[#F5F8F7] border border-dashed border-[#B7C7C0]">
                <div>
                  <p className="text-xs font-medium text-[#14201C]">
                    {fileName ? `File dipilih: ${fileName}` : 'Pilih file .xlsx, .xls, atau .csv'}
                  </p>
                  <p className="text-[11px] text-[#64756F] mt-0.5">
                    Password otomatis dienkripsi aman (scrypt) saat disimpan ke server.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadTemplate('csv')}
                    className="px-3 py-1.5 rounded-lg border border-[#CFD8D4] bg-white text-xs font-medium text-[#3C4F48] cursor-pointer"
                  >
                    Template CSV
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F6B5B] text-white text-xs font-medium cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Pilih File
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#3C4F48]">
                <input
                  type="checkbox"
                  checked={updateExisting}
                  onChange={(e) => setUpdateExisting(e.target.checked)}
                  className="rounded border-[#CFD8D4] accent-[#0F6B5B]"
                />
                Perbarui data pegawai jika User ID sudah terdaftar (kosongkan Password bila tidak diubah)
              </label>

              {importError && (
                <div role="alert" className="px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {importError}
                </div>
              )}

              {importResult && (
                <div className="p-4 rounded-lg bg-[#ECF5F2] border border-[#BBDAD0] text-xs text-[#0B5447] space-y-2">
                  <p className="font-semibold">
                    Hasil impor: {importResult.inserted} ditambahkan · {importResult.updated} diperbarui · {importResult.skipped} dilewati
                  </p>
                  {importResult.errors.length > 0 && (
                    <ul className="list-disc list-inside text-red-800 space-y-0.5 max-h-28 overflow-y-auto">
                      {importResult.errors.map((err, idx) => (
                        <li key={idx}>
                          Baris {err.row} ({err.userId}): {err.message}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {parsedRows.length > 0 && (
                <div className="border border-[#E2E8E4] rounded-lg overflow-hidden">
                  <div className="px-3 py-2 bg-[#F8FAF9] border-b border-[#E2E8E4] text-xs font-medium text-[#52635D]">
                    Pratinjau {parsedRows.length} baris dari spreadsheet
                  </div>
                  <div className="max-h-56 overflow-y-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-white border-b border-[#EEF2F0] text-left text-[#64756F]">
                          <th className="py-2 px-3">Nama</th>
                          <th className="py-2 px-3">User ID</th>
                          <th className="py-2 px-3">Password</th>
                          <th className="py-2 px-3">Jabatan</th>
                          <th className="py-2 px-3">Role</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF2F0]">
                        {parsedRows.slice(0, 50).map((r, i) => (
                          <tr key={i}>
                            <td className="py-1.5 px-3 text-[#14201C]">{r.nama || '(kosong)'}</td>
                            <td className="py-1.5 px-3 font-mono text-[#14201C]">{r.userId || '(kosong)'}</td>
                            <td className="py-1.5 px-3 font-mono text-[#52635D]">
                              {r.password ? `•••• (${r.password.length} kar.)` : '(tetap / kosong)'}
                            </td>
                            <td className="py-1.5 px-3 text-[#52635D]">{r.jabatan || '-'}</td>
                            <td className="py-1.5 px-3 text-[#52635D]">
                              {r.role ? ROLE_LABELS[r.role] : 'Karyawan'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2.5 pt-2 border-t border-[#E6ECE9]">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#CFD8D4] text-sm font-medium text-[#3C4F48] cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  disabled={parsedRows.length === 0 || importing}
                  onClick={handleBulkImport}
                  className="px-4 py-2 rounded-lg bg-[#0F6B5B] hover:bg-[#0B5447] disabled:opacity-50 text-sm font-medium text-white cursor-pointer"
                >
                  {importing ? 'Mengimpor...' : `Impor ${parsedRows.length} Pegawai`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirm */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B1B16]/45" role="dialog" aria-modal="true">
          <div className="bg-white border border-[#DCE4E0] rounded-xl w-full max-w-md p-6 shadow-xl">
            <h3 className="text-base font-semibold text-[#14201C]">Hapus Akun Karyawan?</h3>
            <p className="text-sm text-[#5A6B65] mt-2">
              Akun <strong className="text-[#14201C]">{confirmDelete.nama}</strong> ({confirmDelete.userId}) akan dihapus dan tidak bisa digunakan untuk login.
            </p>
            <div className="flex justify-end gap-2.5 mt-5">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 rounded-lg border border-[#CFD8D4] text-sm font-medium text-[#3C4F48] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-sm font-medium text-white cursor-pointer"
              >
                {deleting ? 'Menghapus...' : 'Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
