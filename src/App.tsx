import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  ClipboardCheck,
  CalendarDays,
  MapPin,
  FileBarChart2,
  Users,
  CloudUpload,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { api } from './api/client.ts';
import type { AppTab, CkgActivity, CkgAgenda, PublicUser, VillageTarget } from './types.ts';
import { LoginView } from './components/LoginView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { ActivitiesView } from './components/ActivitiesView.tsx';
import { AgendaView } from './components/AgendaView.tsx';
import { MapView } from './components/MapView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { EmployeesView } from './components/EmployeesView.tsx';
import { DeployGuideView } from './components/DeployGuideView.tsx';
import { DESA_LIST, PUSKESMAS_NAME, ROLE_LABELS, canDownloadExports } from './data/kebonagung.ts';

interface NavItem {
  id: AppTab;
  label: string;
  icon: React.FC<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'ringkasan', label: 'Ringkasan', icon: LayoutDashboard },
  { id: 'kegiatan', label: 'Kegiatan CKG', icon: ClipboardCheck },
  { id: 'agenda', label: 'Agenda & Jadwal', icon: CalendarDays },
  { id: 'pemetaan', label: 'Pemetaan 12 Desa', icon: MapPin },
  { id: 'laporan', label: 'Laporan & Ekspor', icon: FileBarChart2 },
  { id: 'karyawan', label: 'Data Karyawan', icon: Users, adminOnly: true },
  { id: 'deploy', label: 'Deploy Worker & D1', icon: CloudUpload, adminOnly: true },
];

export default function App() {
  const [authChecking, setAuthChecking] = useState(true);
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>('ringkasan');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openCreateActivity, setOpenCreateActivity] = useState(false);

  const [activities, setActivities] = useState<CkgActivity[]>([]);
  const [agendas, setAgendas] = useState<CkgAgenda[]>([]);
  const [targets, setTargets] = useState<VillageTarget[]>([]);
  const [employees, setEmployees] = useState<PublicUser[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const loadAllData = useCallback(async (user: PublicUser) => {
    setLoadingData(true);
    setDataError(null);
    try {
      const [acts, agds, tgts] = await Promise.all([
        api.getActivities(),
        api.getAgendas(),
        api.getTargets(),
      ]);
      setActivities(acts);
      setAgendas(agds);
      setTargets(tgts);
      if (user.role === 'admin') {
        const emps = await api.getEmployees();
        setEmployees(emps);
      } else {
        setEmployees([]);
      }
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Gagal memuat data aplikasi.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    api
      .me()
      .then((user) => {
        if (cancelled) return;
        setCurrentUser(user);
        return loadAllData(user);
      })
      .catch(() => {
        if (!cancelled) setCurrentUser(null);
      })
      .finally(() => {
        if (!cancelled) setAuthChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [loadAllData]);

  const handleLoginSuccess = async (user: PublicUser) => {
    setCurrentUser(user);
    setActiveTab('ringkasan');
    await loadAllData(user);
  };

  const handleLogout = async () => {
    await api.logout();
    setCurrentUser(null);
    setActivities([]);
    setAgendas([]);
    setTargets([]);
    setEmployees([]);
  };

  const visibleNav = NAV_ITEMS.filter(
    (item) => !item.adminOnly || currentUser?.role === 'admin',
  ).map((item) =>
    item.id === 'laporan' && !canDownloadExports(currentUser?.role)
      ? { ...item, label: 'Hasil Capaian' }
      : item,
  );

  const activeNavLabel =
    visibleNav.find((n) => n.id === activeTab)?.label || 'Ringkasan';

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#F3F6F4] flex items-center justify-center p-6">
        <p className="text-sm font-medium text-[#3C564C]">Memuat SIM-CKG Puskesmas Kebonagung...</p>
      </div>
    );
  }

  if (!currentUser) {
    return <LoginView onSuccess={handleLoginSuccess} />;
  }

  const userInitial = (currentUser.nama || 'U').charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-[#F3F6F4] text-[#12211C] flex">
      {/* Desktop Deep Forest-Emerald Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-[258px] shrink-0 bg-[#0A352D] text-white sticky top-0 h-screen">
        <div className="h-18 px-5 flex items-center gap-3 border-b border-white/10">
          <div className="w-9 h-9 rounded-xl bg-[#197B68] border border-white/15 text-white flex items-center justify-center shrink-0">
            <svg
              viewBox="0 0 24 24"
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold font-display text-white truncate tracking-tight">
              SIM-CKG Kebonagung
            </p>
            <p className="text-[11px] text-[#A8CEC4] truncate">
              Pacitan · {DESA_LIST.length} Desa Binaan
            </p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Menu Utama">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-white/14 text-white shadow-xs'
                    : 'text-[#C2DDD5] hover:bg-white/8 hover:text-white'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#7FE3CB]' : 'text-[#9CC2B7]'}`} aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 bg-[#082B24]/60">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-8 h-8 rounded-lg bg-[#197B68] text-white text-xs font-semibold flex items-center justify-center shrink-0">
              {userInitial}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{currentUser.nama}</p>
              <p className="text-[11px] text-[#A8CEC4] font-mono truncate">
                {ROLE_LABELS[currentUser.role]} · {currentUser.userId}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-white/18 bg-white/6 hover:bg-white/12 text-xs font-medium text-white transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#061C17]/60"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[268px] max-w-[82vw] bg-[#0A352D] text-white h-full flex flex-col shadow-xl">
            <div className="h-14 px-4 flex items-center justify-between border-b border-white/10">
              <p className="text-sm font-semibold font-display text-white">
                SIM-CKG Kebonagung
              </p>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu"
                className="p-1.5 rounded-lg text-[#C2DDD5] hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium ${
                      active ? 'bg-white/14 text-white' : 'text-[#C2DDD5]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10">
              <p className="text-xs font-semibold text-white truncate">{currentUser.nama}</p>
              <p className="text-[11px] text-[#A8CEC4] font-mono truncate mb-3">
                {ROLE_LABELS[currentUser.role]} · {currentUser.userId}
              </p>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-white/20 text-xs font-medium text-white"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="no-print h-14 lg:h-16 bg-white/95 backdrop-blur-sm border-b border-[#DFE6E2] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#2C423A] hover:bg-[#F0F4F2]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-[#647871] truncate">{PUSKESMAS_NAME}</span>
              <span className="hidden sm:inline text-[#BCCAC4]" aria-hidden="true">/</span>
              <span className="font-semibold text-[#12211C] truncate">{activeNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-[#4C6159] whitespace-nowrap">
              {ROLE_LABELS[currentUser.role]}
              <span className="mx-1.5 text-[#B4C3BC]" aria-hidden="true">·</span>
              <strong className="font-medium text-[#12211C]">{currentUser.nama}</strong>
            </span>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1380px] w-full mx-auto">
          {dataError && (
            <div role="alert" className="mb-5 px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
              {dataError}
            </div>
          )}

          {loadingData && activities.length === 0 ? (
            <div className="space-y-4">
              <div className="h-32 w-full bg-[#DCE6E2] rounded-2xl animate-pulse" />
              <div className="h-28 w-full bg-white border border-[#DFE6E2] rounded-xl animate-pulse" />
              <div className="h-64 w-full bg-white border border-[#DFE6E2] rounded-xl animate-pulse" />
            </div>
          ) : (
            <>
              {activeTab === 'ringkasan' && (
                <DashboardView
                  activities={activities}
                  agendas={agendas}
                  targets={targets}
                  currentUser={currentUser}
                  onNavigate={setActiveTab}
                  onQuickAddActivity={() => {
                    setOpenCreateActivity(true);
                    setActiveTab('kegiatan');
                  }}
                />
              )}

              {activeTab === 'kegiatan' && (
                <ActivitiesView
                  activities={activities}
                  currentUser={currentUser}
                  onChanged={() => loadAllData(currentUser)}
                  openCreateOnMount={openCreateActivity}
                  onClearOpenCreate={() => setOpenCreateActivity(false)}
                />
              )}

              {activeTab === 'agenda' && (
                <AgendaView
                  agendas={agendas}
                  currentUser={currentUser}
                  onChanged={() => loadAllData(currentUser)}
                />
              )}

              {activeTab === 'pemetaan' && (
                <MapView
                  activities={activities}
                  targets={targets}
                  currentUser={currentUser}
                  onTargetsChanged={() => loadAllData(currentUser)}
                />
              )}

              {activeTab === 'laporan' && (
                <ReportsView
                  activities={activities}
                  targets={targets}
                  currentUser={currentUser}
                />
              )}

              {activeTab === 'karyawan' && currentUser.role === 'admin' && (
                <EmployeesView
                  employees={employees}
                  currentUser={currentUser}
                  onChanged={() => loadAllData(currentUser)}
                />
              )}

              {activeTab === 'deploy' && currentUser.role === 'admin' && (
                <DeployGuideView />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
