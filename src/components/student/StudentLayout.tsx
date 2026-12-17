import React, { useState } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import {
  LayoutDashboard,
  FileEdit,
  User,
  LogOut,
  Menu,
  School,
  Calendar,
  ClipboardList,
  Download,
  FileUp,
  X,
} from 'lucide-react';

export const StudentLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { signOut, user } = useAuth();
  const { isEditorial, isHeritage } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  const menuItems = [
    { icon: LayoutDashboard, label: 'Dashboard', path: '/student/dashboard' },
    { icon: FileEdit, label: 'Formulir Pendaftaran', path: '/student/application' },
    { icon: FileUp, label: 'Upload Berkas', path: '/student/documents' },
    { icon: Calendar, label: 'Interview', path: '/student/interview' },
    { icon: ClipboardList, label: 'Ujian', path: '/student/exams' },
    { icon: Download, label: 'Generate Dokumen', path: '/student/generate' },
    { icon: User, label: 'Profil', path: '/student/profile' },
  ];

  if (isEditorial) {
    const mobileBottomItems = [
      { icon: LayoutDashboard, label: 'Beranda', path: '/student/dashboard' },
      { icon: FileEdit, label: 'Formulir', path: '/student/application' },
      { icon: FileUp, label: 'Berkas', path: '/student/documents' },
      { icon: ClipboardList, label: 'Ujian', path: '/student/exams' },
    ];

    return (
      <div className={`min-h-screen ${isHeritage ? 'bg-[#FAF8F5] text-[#1C1917]' : 'bg-[#F7F8FA] text-slate-900'}`}>
        <div
          className={`fixed inset-0 bg-slate-900/40 backdrop-blur-[1px] z-40 lg:hidden transition-opacity ${
            sidebarOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
          onClick={() => setSidebarOpen(false)}
        />

        {/* Fixed Left Sidebar (Desktop) & Slide-in Drawer (Mobile) */}
        <aside
          className={`fixed top-0 left-0 z-50 h-full w-64 transform transition-transform lg:translate-x-0 ${
            isHeritage
              ? 'bg-[#F5F1E8] border-r border-[#E7E2D8]'
              : 'bg-white border-r border-slate-200'
          } ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
        >
          <div className="h-full flex flex-col">
            <div
              className={`px-5 h-16 flex items-center justify-between border-b ${
                isHeritage ? 'border-[#E7E2D8]' : 'border-slate-200'
              }`}
            >
              <Link
                to="/student/dashboard"
                onClick={() => setSidebarOpen(false)}
                className="flex items-center gap-2.5 min-w-0"
              >
                <div
                  className="h-8 w-8 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{
                    backgroundColor: isHeritage ? 'rgba(176, 141, 87, 0.14)' : 'var(--theme-accent-soft)',
                    color: isHeritage ? '#B08D57' : 'var(--theme-accent)',
                  }}
                >
                  <School className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <span
                    className={`block font-bold tracking-tight truncate ${
                      isHeritage ? 'font-serif-editorial text-base text-[#1C1917]' : 'text-sm text-slate-900'
                    }`}
                  >
                    Portal Siswa
                  </span>
                  <span className={`block text-[11px] truncate ${isHeritage ? 'text-[#57534E]' : 'text-slate-500'}`}>
                    SPMB Online
                  </span>
                </div>
              </Link>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Tutup menu"
                className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav aria-label="Menu Siswa" className="flex-1 p-3.5 space-y-1 overflow-y-auto">
              {menuItems.map((item) => {
                const Icon = item.icon;
                const isActive = location.pathname === item.path;
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={() => setSidebarOpen(false)}
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-colors ${
                      isActive
                        ? 'font-semibold'
                        : isHeritage
                          ? 'font-medium text-[#57534E] hover:text-[#1C1917] hover:bg-white/70'
                          : 'font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                    }`}
                    style={
                      isActive
                        ? {
                            backgroundColor: 'var(--theme-accent-soft)',
                            color: 'var(--theme-accent)',
                          }
                        : undefined
                    }
                  >
                    <Icon className="h-4 w-4 flex-shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className={`p-4 border-t ${isHeritage ? 'border-[#E7E2D8]' : 'border-slate-200'}`}>
              <div
                className={`rounded-xl p-3 mb-3 border ${
                  isHeritage ? 'bg-white/80 border-[#E7E2D8]' : 'bg-slate-50 border-slate-200/80'
                }`}
              >
                <p className={`text-[11px] font-medium mb-0.5 ${isHeritage ? 'text-[#57534E]' : 'text-slate-500'}`}>
                  Akun Siswa
                </p>
                <p className={`text-xs font-semibold truncate ${isHeritage ? 'text-[#1C1917]' : 'text-slate-800'}`}>
                  {user?.email}
                </p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-sm font-medium text-red-600 hover:bg-red-50 transition-colors"
              >
                <LogOut className="h-4 w-4 flex-shrink-0" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        </aside>

        <div className="lg:pl-64 flex flex-col min-h-screen">
          <header
            className={`sticky top-0 z-30 border-b backdrop-blur-sm ${
              isHeritage ? 'bg-[#FAF8F5]/95 border-[#E7E2D8]' : 'bg-white/95 border-slate-200'
            }`}
          >
            <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  aria-label="Buka menu navigasi"
                  className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
                >
                  <Menu className="h-5 w-5" />
                </button>
                <span
                  className={`font-semibold truncate ${
                    isHeritage ? 'font-serif-editorial text-lg text-[#1C1917]' : 'text-base text-slate-900'
                  }`}
                >
                  {menuItems.find((m) => m.path === location.pathname)?.label || 'Portal Siswa'}
                </span>
              </div>

              <div className="flex items-center gap-2.5 flex-shrink-0">
                <span className="hidden sm:inline text-xs text-slate-500 max-w-[200px] truncate">
                  {user?.email}
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border transition-colors ${
                    isHeritage
                      ? 'border-[#E7E2D8] bg-white text-[#57534E] hover:text-red-600 hover:border-red-200'
                      : 'border-slate-200 bg-white text-slate-600 hover:text-red-600 hover:bg-red-50/50 hover:border-red-200'
                  }`}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Keluar</span>
                </button>
              </div>
            </div>
          </header>

          <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 lg:pb-10">
            <Outlet />
          </main>
        </div>

        {/* Thumb-friendly Bottom Navigation Bar for Mobile */}
        <nav
          aria-label="Navigasi Cepat Siswa"
          className={`lg:hidden fixed bottom-0 inset-x-0 z-40 border-t ${
            isHeritage ? 'bg-[#FAF8F5] border-[#E7E2D8]' : 'bg-white border-slate-200'
          }`}
        >
          <div className="grid grid-cols-5 h-16">
            {mobileBottomItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex flex-col items-center justify-center gap-1 text-[11px] transition-colors ${
                    isActive ? 'font-semibold' : 'font-medium text-slate-500 hover:text-slate-800'
                  }`}
                  style={isActive ? { color: 'var(--theme-accent)' } : undefined}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800"
            >
              <Menu className="h-4 w-4" />
              <span>Menu</span>
            </button>
          </div>
        </nav>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <div className={`fixed inset-0 bg-slate-900 bg-opacity-50 z-40 lg:hidden transition-opacity ${
        sidebarOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`} onClick={() => setSidebarOpen(false)} />

      <aside className={`fixed top-0 left-0 z-50 h-full w-64 bg-white border-r border-slate-200 transform transition-transform lg:translate-x-0 ${
        sidebarOpen ? 'translate-x-0' : '-translate-x-full'
      }`}>
        <div className="h-full flex flex-col">
          <div className="p-6 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 bg-emerald-600 rounded-lg flex items-center justify-center">
                <School className="h-6 w-6 text-white" />
              </div>
              <div>
                <h2 className="font-bold text-slate-800">SPMB Siswa</h2>
                <p className="text-xs text-slate-500">Portal Pendaftaran</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-2 text-slate-500 hover:bg-slate-100 rounded-lg"
              aria-label="Tutup menu"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setSidebarOpen(false)}
                  className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                    isActive
                      ? 'bg-emerald-50 text-emerald-600'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="font-medium">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="p-4 border-t border-slate-200">
            <div className="bg-slate-50 rounded-lg p-4 mb-3">
              <p className="text-xs text-slate-500 mb-1">Logged in as</p>
              <p className="text-sm font-medium text-slate-800 truncate">{user?.email}</p>
            </div>
            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-3 px-4 py-3 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
            >
              <LogOut className="h-5 w-5" />
              <span className="font-medium">Logout</span>
            </button>
          </div>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
          <div className="px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg"
              aria-label="Buka menu"
            >
              <Menu className="h-6 w-6" />
            </button>
            <div className="flex-1 lg:flex-none min-w-0">
              <h1 className="text-lg sm:text-xl font-bold text-slate-800 truncate">Portal Siswa</h1>
            </div>
          </div>
        </header>

        <main className="p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
