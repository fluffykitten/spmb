import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle, Eye, EyeOff, Lock, ArrowLeft } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useTheme } from '../contexts/ThemeContext';

export const ResetPassword: React.FC = () => {
  const navigate = useNavigate();
  const { isEditorial, isHeritage } = useTheme();
  const [checkingSession, setCheckingSession] = useState(true);
  const [hasRecoverySession, setHasRecoverySession] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    let mounted = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === 'PASSWORD_RECOVERY' || (session && window.location.hash.includes('type=recovery'))) {
        setHasRecoverySession(true);
        setCheckingSession(false);
      } else if (session) {
        setHasRecoverySession(true);
        setCheckingSession(false);
      }
    });

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        if (data.session) {
          setHasRecoverySession(true);
        }
      })
      .finally(() => {
        if (mounted) setCheckingSession(false);
      });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (newPassword.length < 6) {
      setError('Password baru minimal 6 karakter.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Konfirmasi password baru tidak cocok.');
      return;
    }

    try {
      setSaving(true);
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateError) {
        setError(updateError.message || 'Gagal memperbarui password.');
        return;
      }

      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan password.');
    } finally {
      setSaving(false);
    }
  };

  const wrapperClass = isEditorial
    ? `min-h-screen flex flex-col ${isHeritage ? 'bg-[#FAF8F5] text-[#1C1917]' : 'bg-[#F7F8FA] text-slate-900'}`
    : 'min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-slate-100 flex flex-col';

  const cardClass = isEditorial
    ? `w-full max-w-[430px] bg-white p-6 sm:p-8 shadow-sm space-y-6 ${
        isHeritage ? 'border border-[#E7E2D8] rounded-xl' : 'border border-slate-200 rounded-2xl'
      }`
    : 'w-full max-w-md bg-white rounded-2xl shadow-xl p-8 space-y-6';

  return (
    <div className={wrapperClass}>
      <header
        className={
          isEditorial
            ? `border-b bg-white ${isHeritage ? 'border-[#E7E2D8]' : 'border-slate-200'}`
            : 'border-b border-slate-200 bg-white/80 backdrop-blur-sm'
        }
      >
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Lock className="h-4 w-4 text-blue-600" />
            <span className={isHeritage ? 'font-serif-editorial text-base' : undefined}>
              Portal SPMB
            </span>
          </Link>
          <Link
            to="/login"
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali ke Login
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className={cardClass}>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Atur Password Baru
            </h1>
            {isHeritage && (
              <div className="h-[1.5px] w-12 mt-2" style={{ backgroundColor: '#B08D57' }} />
            )}
            <p className="text-sm text-slate-600 mt-1.5">
              Masukkan password baru untuk akun portal SPMB Anda.
            </p>
          </div>

          {checkingSession ? (
            <div className="py-8 text-center text-sm text-slate-500">
              Memverifikasi tautan reset password...
            </div>
          ) : done ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-sm text-emerald-800">
                <CheckCircle className="h-4 w-4 text-emerald-600 mt-0.5 flex-shrink-0" />
                <span>
                  Password berhasil diperbarui. Anda sekarang dapat masuk menggunakan password baru.
                </span>
              </div>
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 transition-colors"
                style={
                  isEditorial
                    ? {
                        backgroundColor: 'var(--theme-accent)',
                        color: 'var(--theme-accent-fg)',
                      }
                    : undefined
                }
              >
                Lanjut ke Halaman Login
              </button>
            </div>
          ) : !hasRecoverySession ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-sm text-amber-800">
                <AlertCircle className="h-4 w-4 text-amber-600 mt-0.5 flex-shrink-0" />
                <span>
                  Tautan reset password tidak ditemukan atau sudah kedaluwarsa. Silakan ajukan
                  reset password ulang dari halaman Login.
                </span>
              </div>
              <Link
                to="/login"
                className="block w-full text-center py-2.5 px-4 rounded-xl text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 transition-colors"
                style={
                  isEditorial
                    ? {
                        backgroundColor: 'var(--theme-accent)',
                        color: 'var(--theme-accent-fg)',
                      }
                    : undefined
                }
              >
                Kembali ke Halaman Login
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="p-3.5 rounded-xl border border-red-200 bg-red-50 flex items-start gap-2.5 text-sm text-red-800">
                  <AlertCircle className="h-4 w-4 text-red-600 mt-0.5 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label htmlFor="newPassword" className="block text-sm font-medium text-slate-800 mb-1.5">
                  Password Baru
                </label>
                <div className="relative">
                  <input
                    id="newPassword"
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    minLength={6}
                    required
                    autoComplete="new-password"
                    className="w-full px-3.5 py-2.5 pr-11 bg-white border border-slate-300 rounded-xl text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="Minimal 6 karakter"
                    disabled={saving}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900"
                    aria-label={showNewPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="confirmPassword" className="block text-sm font-medium text-slate-800 mb-1.5">
                  Konfirmasi Password Baru
                </label>
                <div className="relative">
                  <input
                    id="confirmPassword"
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    minLength={6}
                    required
                    autoComplete="new-password"
                    className="w-full px-3.5 py-2.5 pr-11 bg-white border border-slate-300 rounded-xl text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="Ulangi password baru"
                    disabled={saving}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900"
                    aria-label={showConfirmPassword ? 'Sembunyikan konfirmasi password' : 'Tampilkan konfirmasi password'}
                  >
                    {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 shadow-sm transition-colors disabled:opacity-50"
                style={
                  isEditorial
                    ? {
                        backgroundColor: 'var(--theme-accent)',
                        color: 'var(--theme-accent-fg)',
                      }
                    : undefined
                }
              >
                {saving ? 'Menyimpan...' : 'Simpan Password Baru'}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
};
