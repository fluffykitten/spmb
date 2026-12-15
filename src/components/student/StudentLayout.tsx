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
      { icon: Calendar, label: 'Interview', path: '/student/interview' },
      { icon: ClipboardList, label: 'Ujian', path: '/student/exams' },
      { icon: User, label: 'Profil', path: '/student/profile' },
    ];

    return (
      <div className={`min-h-screen text-[#111111] ${isHeritage ? 'bg-[#FAF8F5]' : 'bg-white'}`}>
        <header className="sticky top-0 z-30 bg-white border-b border-[#E5E5E5]">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
            <Link to="/student/dashboard" className="flex items-center gap-2.5 flex-shrink-0">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: isHeritage ? '#B08D57' : 'var(--theme-accent)' }}
              />
              <span
                className={`font-semibold tracking-tight text-[#111111] ${
                  isHeritage ? 'font-serif-editorial text-base' : 'text-sm'
                }`}
              >
                Portal Siswa
              </span>
            </Link>

            <nav className="hidden lg:flex items-center gap-1 h-full">
              {menuItems.map((item) => {
                const isActive = location.pathname === item.path;
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    className={`h-full inline-flex items-center px-3 text-sm font-medium border-b-2 transition-colors ${
                      isActive
                        ? 'text-[#111111]'
                        : 'border-transparent text-[#666666] hover:text-[#111111]'
                    }`}
                    style={isActive ? { borderColor: 'var(--theme-accent)' } : undefined}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="flex items-center gap-2 flex-shrink-0">
              <Link
                to="/student/documents"
                className="lg:hidden inline-flex items-center gap-1 text-xs font-medium text-[#666666] hover:text-[#111111] border border-[#E5E5E5] rounded-md px-2 py-1.5"
              >
                <FileUp className="h-3.5 w-3.5" />
                Berkas
              </Link>
              <Link
                to="/student/generate"
                className="lg:hidden inline-flex items-center gap-1 text-xs font-medium text-[#666666] hover:text-[#111111] border border-[#E5E5E5] rounded-md px-2 py-1.5"
              >
                <Download className="h-3.5 w-3.5" />
                Surat
              </Link>
              <span className="hidden md:inline text-xs text-[#666666] max-w-[160px] truncate">
                {user?.email}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#666666] hover:text-red-600 px-2.5 py-1.5 rounded-md border border-[#E5E5E5] transition-colors"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Keluar</span>
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 lg:pb-10">
          <Outlet />
        </main>

        {/* Thumb-friendly Bottom Navigation Bar for Mobile */}
        <nav
          aria-label="Navigasi Siswa"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#E5E5E5]"
        >
          <div className="grid grid-cols-5 h-16">
            {mobileBottomItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                    isActive ? 'text-[#111111]' : 'text-[#666666]'
                  }`}
                  style={isActive ? { color: 'var(--theme-accent)' } : undefined}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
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
