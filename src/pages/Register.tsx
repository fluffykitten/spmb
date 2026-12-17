import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { supabase } from '../lib/supabase';
import { School, AlertCircle, CheckCircle, ArrowLeft, Eye, EyeOff, Mail } from 'lucide-react';
import { validatePhoneNumber, formatPhoneNumber, sendWhatsAppNotification } from '../lib/whatsappNotification';

export const Register: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [error, setError] = useState('');
  const [successMode, setSuccessMode] = useState<'none' | 'confirm_email' | 'signed_in'>('none');
  const [loading, setLoading] = useState(false);
  const [logoUrl, setLogoUrl] = useState('');
  const [registrationClosedReason, setRegistrationClosedReason] = useState<string | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { signUp, user, profile } = useAuth();
  const { isEditorial, isHeritage } = useTheme();
  const navigate = useNavigate();

  useEffect(() => {
    const fetchConfig = async () => {
      const { data: configRows } = await supabase
        .from('app_config')
        .select('key, value')
        .in('key', [
          'school_logo',
          'registration_open',
          'registration_start',
          'registration_end',
          'registration_message'
        ]);

      if (!configRows) return;

      const configMap: Record<string, any> = {};
      configRows.forEach((row: { key: string; value: any }) => {
        configMap[row.key] = row.value;
      });

      if (configMap.school_logo) {
        setLogoUrl(configMap.school_logo as string);
      }

      const now = new Date();
      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const regOpen = configMap.registration_open !== false && configMap.registration_open !== 'false';
      const regStart = typeof configMap.registration_start === 'string' ? configMap.registration_start.trim() : '';
      const regEnd = typeof configMap.registration_end === 'string' ? configMap.registration_end.trim() : '';
      const customMessage =
        typeof configMap.registration_message === 'string' ? configMap.registration_message.trim() : '';

      const formatTanggal = (isoDate: string) =>
        new Date(`${isoDate}T00:00:00`).toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'long',
          year: 'numeric'
        });

      if (!regOpen) {
        setRegistrationClosedReason(customMessage || 'Pendaftaran SPMB saat ini sedang ditutup.');
      } else if (regStart && todayStr < regStart) {
        setRegistrationClosedReason(
          `Pendaftaran SPMB belum dibuka. Pendaftaran dimulai pada ${formatTanggal(regStart)}.`
        );
      } else if (regEnd && todayStr > regEnd) {
        setRegistrationClosedReason(
          `Periode pendaftaran SPMB telah berakhir pada ${formatTanggal(regEnd)}.`
        );
      } else {
        setRegistrationClosedReason(null);
      }
    };

    fetchConfig();
  }, []);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (user && profile) {
      if (profile.role === 'admin') {
        navigate('/admin/dashboard');
      } else {
        navigate('/student/dashboard');
      }
    }
  }, [user, profile, navigate]);

  const validateForm = (): boolean => {
    if (!fullName.trim()) {
      setError('Nama lengkap wajib diisi');
      return false;
    }

    if (!email.trim()) {
      setError('Email wajib diisi');
      return false;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      setError('Format email tidak valid');
      return false;
    }

    if (!phoneNumber.trim()) {
      setError('Nomor HP wajib diisi');
      return false;
    }

    if (!validatePhoneNumber(phoneNumber)) {
      setError('Format nomor HP tidak valid. Gunakan format 08xxx atau 628xxx');
      return false;
    }

    if (password.length < 6) {
      setError('Password minimal 6 karakter');
      return false;
    }

    if (password !== confirmPassword) {
      setError('Password dan konfirmasi password tidak sama');
      return false;
    }

    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMode('none');

    if (registrationClosedReason) {
      setError(registrationClosedReason);
      return;
    }

    if (!validateForm()) {
      return;
    }

    setLoading(true);

    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setLoading(false);
      setError('Registrasi timeout. Silakan coba lagi.');
    }, 15000);

    try {
      const normalizedEmail = email.trim().toLowerCase();
      const trimmedName = fullName.trim();
      const formattedPhone = formatPhoneNumber(phoneNumber);

      console.log('[Register] Attempting registration for:', normalizedEmail);
      const { data, error: signUpError } = await signUp(
        normalizedEmail,
        password,
        trimmedName,
        formattedPhone
      );

      if (timeoutRef.current) clearTimeout(timeoutRef.current);

      if (signUpError) {
        console.error('[Register] Registration error:', signUpError);
        const lower = signUpError.message.toLowerCase();
        if (lower.includes('already registered') || lower.includes('already been registered')) {
          setError('Email sudah terdaftar. Silakan gunakan email lain atau login.');
        } else if (lower.includes('rate limit') || lower.includes('too many requests')) {
          setError('Terlalu banyak percobaan. Tunggu beberapa menit.');
        } else if (lower.includes('password')) {
          setError('Password terlalu lemah. Gunakan minimal 6 karakter.');
        } else {
          setError(signUpError.message || 'Terjadi kesalahan saat mendaftar. Silakan coba lagi.');
        }
        return;
      }

      // When email confirmation is enabled, Supabase returns an empty identities array for existing emails
      if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setError('Email sudah terdaftar. Silakan gunakan email lain atau login.');
        return;
      }

      console.log('[Register] Registration successful');

      if (data?.session) {
        // Auto-signed-in (email confirmation disabled): send welcome WhatsApp notification
        sendWhatsAppNotification({
          phone: formattedPhone,
          templateKey: 'registration_success',
          variables: {
            nama_lengkap: trimmedName,
            email: normalizedEmail
          }
        }).then(result => {
          if (!result.success) {
            console.warn('WhatsApp notification skipped/failed:', result.error);
          }
        }).catch(err => {
          console.error('Error sending WhatsApp notification:', err);
        });

        setSuccessMode('signed_in');
      } else {
        // Email confirmation enabled: instruct the user to verify email before logging in
        setSuccessMode('confirm_email');
      }
    } catch (err) {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      console.error('[Register] Registration exception:', err);
      if (err instanceof TypeError && err.message.includes('fetch')) {
        setError('Tidak dapat terhubung ke server. Periksa koneksi internet Anda.');
      } else {
        setError('Terjadi kesalahan. Silakan coba lagi.');
      }
    } finally {
      setLoading(false);
    }
  };

  if (successMode !== 'none') {
    const isConfirmEmail = successMode === 'confirm_email';
    if (isEditorial) {
      return (
        <div className={`min-h-screen text-[#111111] flex items-center justify-center p-4 ${isHeritage ? 'bg-[#FAF8F5]' : 'bg-white'}`}>
          <div className="w-full max-w-[420px] bg-white border border-[#E5E5E5] rounded-lg p-8 space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#E5E5E5] bg-[#FAFAFA] text-xs font-medium">
              <span
                className={`h-2 w-2 rounded-full ${isConfirmEmail ? 'bg-amber-500' : 'bg-emerald-600'}`}
              />
              {isConfirmEmail ? 'Menunggu Konfirmasi Email' : 'Akun Aktif'}
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-[#111111]">
              {isConfirmEmail ? 'Periksa Email Anda' : 'Registrasi Berhasil'}
            </h2>
            <p className="text-sm text-[#666666] leading-relaxed">
              {isConfirmEmail
                ? `Kami telah mengirimkan tautan konfirmasi ke ${email.trim().toLowerCase()}. Klik tautan tersebut sebelum masuk ke portal.`
                : 'Akun Anda telah dibuat. Mengarahkan ke portal siswa...'}
            </p>
            <Link
              to={isConfirmEmail ? '/login' : '/student/dashboard'}
              className="block w-full text-center py-2.5 px-4 rounded-lg text-sm font-semibold transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--theme-accent)',
                color: 'var(--theme-accent-fg)',
              }}
            >
              {isConfirmEmail ? 'Ke Halaman Masuk' : 'Masuk ke Portal'}
            </Link>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          <div className="bg-white rounded-2xl shadow-xl p-8">
            <div className="text-center">
              <div className={`h-16 w-16 rounded-full flex items-center justify-center mx-auto mb-4 ${isConfirmEmail ? 'bg-blue-600' : 'bg-emerald-600'}`}>
                {isConfirmEmail ? (
                  <Mail className="h-8 w-8 text-white" />
                ) : (
                  <CheckCircle className="h-8 w-8 text-white" />
                )}
              </div>
              <h2 className="text-2xl font-bold text-slate-800 mb-2">
                {isConfirmEmail ? 'Periksa Email Anda' : 'Registrasi Berhasil!'}
              </h2>
              <p className="text-slate-600 mb-6">
                {isConfirmEmail
                  ? `Kami telah mengirimkan link konfirmasi ke ${email.trim().toLowerCase()}. Silakan klik link tersebut untuk mengaktifkan akun Anda sebelum login.`
                  : 'Akun Anda telah berhasil dibuat. Mengarahkan ke dashboard...'}
              </p>
              <Link
                to={isConfirmEmail ? '/login' : '/student/dashboard'}
                className="inline-block bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 transition-colors"
              >
                {isConfirmEmail ? 'Ke Halaman Login' : 'Masuk ke Dashboard'}
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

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
            <Link to="/login" className="text-xs font-semibold text-slate-600 hover:text-slate-900">
              ← Sudah Punya Akun
            </Link>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-4 py-10">
          <div
            className={`w-full max-w-[450px] space-y-6 bg-white p-6 sm:p-8 shadow-sm ${
              isHeritage
                ? 'border border-[#E7E2D8] rounded-xl'
                : 'border border-slate-200 rounded-2xl'
            }`}
          >
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">Buat Akun Pendaftaran</h1>
              {isHeritage && (
                <div className="h-[1.5px] w-12 mt-2" style={{ backgroundColor: '#B08D57' }} />
              )}
              <p className="text-sm text-slate-600 mt-2">
                Langkah awal untuk mengisi formulir dan memantau status seleksi.
              </p>
            </div>

            {registrationClosedReason && (
              <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50 flex items-start gap-2.5 text-sm text-amber-800">
                <span className="h-2 w-2 rounded-full bg-amber-500 mt-1.5 flex-shrink-0" />
                <span>{registrationClosedReason}</span>
              </div>
            )}

            {error && (
              <div className="p-3.5 rounded-xl border border-red-200 bg-red-50 flex items-start gap-2.5 text-sm text-red-800">
                <span className="h-2 w-2 rounded-full bg-red-600 mt-1.5 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="fullName" className="block text-sm font-medium text-slate-800 mb-1.5">
                  Nama Lengkap Siswa
                </label>
                <input
                  id="fullName"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  autoComplete="name"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 outline-none"
                  placeholder="Nama lengkap sesuai akta"
                  disabled={loading}
                />
              </div>

              <div>
                <label htmlFor="email" className="block text-sm font-medium text-slate-800 mb-1.5">
                  Email Aktif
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
                <label htmlFor="phoneNumber" className="block text-sm font-medium text-slate-800 mb-1.5">
                  Nomor HP / WhatsApp
                </label>
                <input
                  id="phoneNumber"
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  required
                  autoComplete="tel"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 outline-none tabular-nums"
                  placeholder="08123456789"
                  disabled={loading}
                />
                <p className="text-xs text-slate-500 mt-1">
                  Digunakan untuk pengiriman notifikasi status pendaftaran via WhatsApp.
                </p>
              </div>

              <div>
                <label htmlFor="password" className="block text-sm font-medium text-slate-800 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete="new-password"
                    className="w-full px-3.5 py-2.5 pr-11 bg-white border border-slate-300 rounded-xl text-slate-900 outline-none"
                    placeholder="Minimal 6 karakter"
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

              <div>
                <label htmlFor="confirmPassword" className="block text-sm font-medium text-slate-800 mb-1.5">
                  Konfirmasi Password
                </label>
                <div className="relative">
                  <input
                    id="confirmPassword"
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    autoComplete="new-password"
                    className="w-full px-3.5 py-2.5 pr-11 bg-white border border-slate-300 rounded-xl text-slate-900 outline-none"
                    placeholder="Ulangi password"
                    disabled={loading}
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
                disabled={loading || Boolean(registrationClosedReason)}
                className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50 mt-2"
                style={{
                  backgroundColor: 'var(--theme-accent)',
                  color: 'var(--theme-accent-fg)',
                }}
              >
                {registrationClosedReason ? 'Pendaftaran Ditutup' : loading ? 'Memproses...' : 'Daftar Sekarang'}
              </button>
            </form>

            <p className="text-center text-sm text-slate-600">
              Sudah punya akun?{' '}
              <Link
                to="/login"
                className="font-semibold hover:underline"
                style={{ color: 'var(--theme-accent)' }}
              >
                Masuk di sini
              </Link>
            </p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="bg-white rounded-2xl shadow-xl p-8">
          <div className="mb-8">
            <Link
              to="/login"
              className="inline-flex items-center gap-2 text-slate-600 hover:text-slate-800 mb-6 transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              Kembali ke Login
            </Link>

            <div className="text-center">
              {logoUrl ? (
                <img src={logoUrl} alt="Logo" className="h-20 w-20 mx-auto mb-4 object-contain" />
              ) : (
                <div className="h-20 w-20 mx-auto mb-4 bg-blue-600 rounded-xl flex items-center justify-center">
                  <School className="h-12 w-12 text-white" />
                </div>
              )}
              <h1 className="text-3xl font-bold text-slate-800">Daftar Akun Siswa</h1>
              <p className="text-slate-600 mt-2">Buat akun baru untuk mendaftar SPMB</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {registrationClosedReason && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-3">
                <AlertCircle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-amber-900">{registrationClosedReason}</p>
              </div>
            )}

            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
                <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-red-800">{error}</p>
              </div>
            )}

            <div>
              <label htmlFor="fullName" className="block text-sm font-medium text-slate-700 mb-2">
                Nama Lengkap
              </label>
              <input
                id="fullName"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                autoComplete="name"
                className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                placeholder="Nama lengkap Anda"
                disabled={loading}
              />
            </div>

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
              <label htmlFor="phoneNumber" className="block text-sm font-medium text-slate-700 mb-2">
                Nomor HP / WhatsApp
              </label>
              <input
                id="phoneNumber"
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                required
                autoComplete="tel"
                className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                placeholder="08123456789 atau 628123456789"
                disabled={loading}
              />
              <p className="text-xs text-slate-500 mt-1">
                Nomor ini akan digunakan untuk notifikasi WhatsApp
              </p>
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-slate-700 mb-2">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="new-password"
                  className="w-full px-4 py-3 pr-11 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                  placeholder="Minimal 6 karakter"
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

            <div>
              <label htmlFor="confirmPassword" className="block text-sm font-medium text-slate-700 mb-2">
                Konfirmasi Password
              </label>
              <div className="relative">
                <input
                  id="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  autoComplete="new-password"
                  className="w-full px-4 py-3 pr-11 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all"
                  placeholder="Ulangi password Anda"
                  disabled={loading}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label={showConfirmPassword ? 'Sembunyikan konfirmasi password' : 'Tampilkan konfirmasi password'}
                >
                  {showConfirmPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || Boolean(registrationClosedReason)}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 px-4 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {registrationClosedReason ? 'Pendaftaran Ditutup' : loading ? 'Memproses...' : 'Daftar Sekarang'}
            </button>
          </form>

          <div className="mt-6 text-center">
            <p className="text-sm text-slate-600">
              Sudah punya akun?{' '}
              <Link to="/login" className="text-blue-600 hover:text-blue-700 font-medium">
                Login di sini
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
