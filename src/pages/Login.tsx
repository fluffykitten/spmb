import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { supabase } from '../lib/supabase';
import { School, AlertCircle, CheckCircle, Eye, EyeOff } from 'lucide-react';

function mapLoginError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('dinonaktifkan')) {
    return message;
  }
  if (lower.includes('email not confirmed')) {
    return 'Email Anda belum dikonfirmasi. Silakan cek kotak masuk atau folder spam Anda.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Terlalu banyak percobaan login. Silakan tunggu beberapa menit.';
  }
  if (lower.includes('invalid login credentials') || lower.includes('invalid_credentials')) {
    return 'Email atau password salah. Silakan coba lagi.';
  }
  return message || 'Terjadi kesalahan. Silakan coba lagi.';
}

export const Login: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetSending, setResetSending] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { signIn, user, profile } = useAuth();
  const { isEditorial, isHeritage } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const state = location.state as { message?: string } | null;
    if (state?.message) {
      setInfoMessage(state.message);
    }
  }, [location.state]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const fetchConfig = async () => {
      const { data: announcementData } = await supabase
        .from('app_config')
        .select('value')
        .eq('key', 'login_announcement')
        .maybeSingle();

      const { data: logoData } = await supabase
        .from('app_config')
        .select('value')
        .eq('key', 'school_logo')
        .maybeSingle();

      if (announcementData?.value) {
        setAnnouncement(announcementData.value as string);
      }

      if (logoData?.value) {
        setLogoUrl(logoData.value as string);
      }
    };

    fetchConfig();
  }, []);

  useEffect(() => {
    if (window.location.hash.includes('type=recovery')) {
      navigate(`/reset-password${window.location.hash}`, { replace: true });
      return;
    }
    if (user && profile) {
      if (profile.role === 'admin') {
        navigate('/admin/dashboard');
      } else {
        navigate('/student/dashboard');
      }
    }
  }, [user, profile, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    setLoading(true);

    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setLoading(false);
      setError('Login timeout. Silakan coba lagi.');
    }, 10000);

    try {
      const { error: signInError } = await signIn(email.trim().toLowerCase(), password);

      if (timeoutRef.current) clearTimeout(timeoutRef.current);

      if (signInError) {
        setError(mapLoginError(signInError.message));
      }
    } catch (err) {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      setError('Terjadi kesalahan. Silakan coba lagi.');
      console.error('Login error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setError('Masukkan alamat email Anda untuk reset password.');
      return;
    }

    setResetSending(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo: `${window.location.origin}/reset-password`,
      });

      if (resetError) {
        setError(mapLoginError(resetError.message));
      } else {
        setInfoMessage('Link reset password telah dikirim ke email Anda jika akun terdaftar.');
        setForgotMode(false);
      }
    } catch (err) {
      console.error('Reset password error:', err);
      setError('Gagal mengirim email reset password. Silakan coba lagi.');
    } finally {
      setResetSending(false);
    }
  };

  if (isEditorial) {
    return (
      <div className={`min-h-screen flex flex-col ${isHeritage ? 'bg-[#FAF8F5] text-[#1C1917]' : 'bg-[#F7F8FA] text-slate-900'}`}>
        <header className={`border-b bg-white ${isHeritage ? 'border-[#E7E2D8]' : 'border-slate-200'}`}>
          <div className="max-w-[460px] w-full mx-auto px-4 h-14 flex items-center justify-between">
            <Link to="/" className="text-sm font-semibold tracking-tight text-slate-900 flex items-center gap-2">
              {logoUrl ? (
                <img src={logoUrl} alt="Logo" className="h-6 w-6 object-contain" />
              ) : (
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: isHeritage ? '#B08D57' : 'var(--theme-accent)' }}
                />
              )}
              <span className={isHeritage ? 'font-serif-editorial text-base' : undefined}>Portal SPMB</span>
            </Link>
            <Link to="/register" className="text-xs font-semibold text-slate-600 hover:text-slate-900">
              Daftar Akun →
            </Link>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-4 py-10">
          <div
            className={`w-full max-w-[430px] space-y-6 bg-white p-6 sm:p-8 shadow-sm ${
              isHeritage
                ? 'border border-[#E7E2D8] rounded-xl'
                : 'border border-slate-200 rounded-2xl'
            }`}
          >
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                {forgotMode ? 'Reset Password Akun' : 'Masuk ke Portal Pendaftaran'}
              </h1>
              {isHeritage && (
                <div className="h-[1.5px] w-12 mt-2" style={{ backgroundColor: '#B08D57' }} />
              )}
              <p className="text-sm text-slate-600 mt-2">
                {forgotMode
                  ? 'Masukkan email terdaftar untuk menerima tautan pengaturan ulang password.'
                  : 'Gunakan email dan password yang telah didaftarkan.'}
              </p>
            </div>

            {infoMessage && (
              <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 flex items-start gap-2.5 text-sm text-emerald-800">
                <span className="h-2 w-2 rounded-full bg-emerald-600 mt-1.5 flex-shrink-0" />
                <span>{infoMessage}</span>
              </div>
            )}

            {error && (
              <div className="p-3.5 rounded-xl border border-red-200 bg-red-50 flex items-start gap-2.5 text-sm text-red-800">
                <span className="h-2 w-2 rounded-full bg-red-600 mt-1.5 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {forgotMode ? (
              <form onSubmit={handleResetPassword} className="space-y-5">
                <div>
                  <label htmlFor="reset-email" className="block text-sm font-medium text-slate-800 mb-1.5">
                    Email Terdaftar
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 outline-none"
                    placeholder="nama@email.com"
                    disabled={resetSending}
                  />
                </div>

                <button
                  type="submit"
                  disabled={resetSending}
                  className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--theme-accent)',
                    color: 'var(--theme-accent-fg)',
                  }}
                >
                  {resetSending ? 'Mengirim...' : 'Kirim Link Reset Password'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(false);
                    setError('');
                  }}
                  className="w-full text-center text-sm text-slate-600 hover:text-slate-900 font-medium"
                >
                  Kembali ke halaman Masuk
                </button>
              </form>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-slate-800 mb-1.5">
                    Email
                  </label>
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 outline-none"
                    placeholder="nama@email.com"
                    disabled={loading}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="password" className="block text-sm font-medium text-slate-800">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMode(true);
                        setError('');
                        setInfoMessage('');
                      }}
                      className="text-xs font-semibold hover:underline"
                      style={{ color: 'var(--theme-accent)' }}
                    >
                      Lupa password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      autoComplete="current-password"
                      className="w-full px-3.5 py-2.5 pr-11 bg-white border border-slate-300 rounded-xl text-slate-900 outline-none"
                      placeholder="••••••••"
                      disabled={loading}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900"
                      aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--theme-accent)',
                    color: 'var(--theme-accent-fg)',
                  }}
                >
                  {loading ? 'Memproses...' : 'Masuk'}
                </button>
              </form>
            )}

            {announcement && (
              <div className="p-4 rounded-lg border border-[#E5E5E5] bg-[#FAFAFA] space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#666666]">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: 'var(--theme-accent)' }}
                  />
                  Pengumuman
                </div>
                <p className="text-sm text-[#111111] whitespace-pre-wrap leading-relaxed">
                  {announcement}
                </p>
              </div>
            )}

            <p className="text-center text-sm text-[#666666]">
              Belum punya akun?{' '}
              <Link
                to="/register"
                className="font-semibold hover:underline"
                style={{ color: 'var(--theme-accent)' }}
              >
                Daftar sekarang
              </Link>
            </p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-5xl grid md:grid-cols-2 gap-8">
        <div className="bg-white rounded-2xl shadow-xl p-8 flex flex-col justify-center">
          <div className="mb-8 text-center">
            {logoUrl ? (
              <img src={logoUrl} alt="Logo" className="h-20 w-20 mx-auto mb-4 object-contain" />
            ) : (
              <div className="h-20 w-20 mx-auto mb-4 bg-blue-600 rounded-xl flex items-center justify-center">
                <School className="h-12 w-12 text-white" />
              </div>
            )}
            <h1 className="text-3xl font-bold text-slate-800">Sistem SPMB</h1>
            <p className="text-slate-600 mt-2">
              {forgotMode ? 'Reset Password Akun' : 'Sistem Penerimaan Murid Baru'}
            </p>
          </div>

          {infoMessage && (
            <div className="mb-6 bg-emerald-50 border border-emerald-200 rounded-lg p-4 flex items-start gap-3">
              <CheckCircle className="h-5 w-5 text-emerald-600 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-emerald-800">{infoMessage}</p>
            </div>
          )}

          {error && (
            <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-red-800">{error}</p>
            </div>
          )}

          {forgotMode ? (
            <form onSubmit={handleResetPassword} className="space-y-6">
              <div>
                <label htmlFor="reset-email" className="block text-sm font-medium text-slate-700 mb-2">
                  Email Terdaftar
                </label>
                <input
                  id="reset-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                  placeholder="nama@email.com"
                  disabled={resetSending}
                />
              </div>

              <button
                type="submit"
                disabled={resetSending}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 px-4 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {resetSending ? 'Mengirim...' : 'Kirim Link Reset Password'}
              </button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(false);
                    setError('');
                  }}
                  className="text-sm text-slate-600 hover:text-slate-800 font-medium"
                >
                  Kembali ke halaman Login
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-slate-700 mb-2">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                  className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                  placeholder="nama@email.com"
                  disabled={loading}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="password" className="block text-sm font-medium text-slate-700">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotMode(true);
                      setError('');
                      setInfoMessage('');
                    }}
                    className="text-xs text-blue-600 hover:text-blue-700 font-medium"
                  >
                    Lupa password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                    className="w-full px-4 py-3 pr-11 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                    placeholder="••••••••"
                    disabled={loading}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 px-4 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? 'Memproses...' : 'Login'}
              </button>
            </form>
          )}

          <div className="mt-6 text-center">
            <p className="text-sm text-slate-600">
              Belum punya akun?{' '}
              <Link to="/register" className="text-blue-600 hover:text-blue-700 font-medium">
                Daftar di sini
              </Link>
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-xl p-8 flex flex-col justify-center">
          <div className="space-y-4">
            <h2 className="text-2xl font-bold text-slate-800">Pengumuman</h2>
            {announcement ? (
              <div className="prose prose-slate max-w-none">
                <p className="text-slate-600 leading-relaxed whitespace-pre-wrap">{announcement}</p>
              </div>
            ) : (
              <div className="text-slate-500 italic">
                <p>Selamat datang di Sistem Penerimaan Murid Baru (SPMB).</p>
                <p className="mt-4">Silakan login menggunakan akun yang telah didaftarkan.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
