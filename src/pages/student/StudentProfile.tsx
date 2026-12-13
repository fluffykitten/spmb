import React, { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';
import { formatPhoneNumber, validatePhoneNumber } from '../../lib/whatsappNotification';
import {
  User,
  Mail,
  Phone,
  Lock,
  Save,
  Eye,
  EyeOff,
  CheckCircle,
  AlertCircle,
  Calendar,
  Hash,
  Loader2
} from 'lucide-react';

interface ApplicantSummary {
  registration_number: string | null;
  status: string;
}

const getStatusBadge = (status: string) => {
  const map: Record<string, { bg: string; text: string; label: string }> = {
    draft: { bg: 'bg-slate-100', text: 'text-slate-700', label: 'Draft' },
    submitted: { bg: 'bg-blue-100', text: 'text-blue-700', label: 'Terkirim' },
    reviewed: { bg: 'bg-amber-100', text: 'text-amber-700', label: 'Direview' },
    approved: { bg: 'bg-emerald-100', text: 'text-emerald-700', label: 'Diterima' },
    rejected: { bg: 'bg-red-100', text: 'text-red-700', label: 'Ditolak' }
  };
  return map[status] || { bg: 'bg-slate-100', text: 'text-slate-700', label: status };
};

export const StudentProfile: React.FC = () => {
  const { user, profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [createdAt, setCreatedAt] = useState<string | null>(null);
  const [applicant, setApplicant] = useState<ApplicantSummary | null>(null);

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const loadProfileData = async () => {
      if (!user) return;
      try {
        setLoading(true);
        const [profileRes, applicantRes] = await Promise.all([
          supabase
            .from('profiles')
            .select('full_name, email, phone, phone_number, created_at')
            .eq('user_id', user.id)
            .maybeSingle(),
          supabase
            .from('applicants')
            .select('registration_number, status')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()
        ]);

        const prof = profileRes.data;
        setFullName(prof?.full_name || profile?.full_name || '');
        setPhoneNumber(prof?.phone_number || prof?.phone || profile?.phone_number || profile?.phone || '');
        setEmail(prof?.email || user.email || '');
        setCreatedAt(prof?.created_at || profile?.created_at || null);

        if (applicantRes.data) {
          setApplicant(applicantRes.data as ApplicantSummary);
        }
      } catch (err) {
        console.error('[StudentProfile] Error loading profile:', err);
      } finally {
        setLoading(false);
      }
    };

    loadProfileData();
  }, [user, profile]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setProfileMsg(null);

    const trimmedName = fullName.trim();
    const trimmedPhone = phoneNumber.trim();

    if (!trimmedName) {
      setProfileMsg({ type: 'error', text: 'Nama lengkap wajib diisi.' });
      return;
    }

    if (trimmedPhone && !validatePhoneNumber(trimmedPhone)) {
      setProfileMsg({
        type: 'error',
        text: 'Format nomor HP tidak valid. Gunakan format 08xxx atau 628xxx.'
      });
      return;
    }

    const formattedPhone = trimmedPhone ? formatPhoneNumber(trimmedPhone) : null;

    try {
      setSavingProfile(true);
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: trimmedName,
          phone: formattedPhone,
          phone_number: formattedPhone,
          updated_at: new Date().toISOString()
        })
        .eq('user_id', user.id);

      if (error) throw error;

      if (formattedPhone) {
        setPhoneNumber(formattedPhone);
      }
      setProfileMsg({ type: 'success', text: 'Profil berhasil diperbarui.' });
    } catch (err: any) {
      console.error('[StudentProfile] Error saving profile:', err);
      setProfileMsg({
        type: 'error',
        text: 'Gagal menyimpan profil: ' + (err?.message || 'Terjadi kesalahan.')
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);

    if (newPassword.length < 6) {
      setPasswordMsg({ type: 'error', text: 'Password baru minimal 6 karakter.' });
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordMsg({ type: 'error', text: 'Konfirmasi password tidak cocok.' });
      return;
    }

    try {
      setSavingPassword(true);
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;

      setNewPassword('');
      setConfirmPassword('');
      setPasswordMsg({ type: 'success', text: 'Password berhasil diperbarui.' });
    } catch (err: any) {
      console.error('[StudentProfile] Error changing password:', err);
      setPasswordMsg({
        type: 'error',
        text: 'Gagal mengubah password: ' + (err?.message || 'Terjadi kesalahan.')
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const initials = (fullName || email || 'S')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 text-emerald-600 animate-spin" />
      </div>
    );
  }

  const badge = applicant ? getStatusBadge(applicant.status) : null;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">Profil Saya</h2>
        <p className="text-slate-600 mt-1">Kelola informasi akun dan keamanan Anda</p>
      </div>

      {/* Ringkasan Akun */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="h-16 w-16 rounded-full bg-emerald-100 text-emerald-700 font-bold text-xl flex items-center justify-center flex-shrink-0">
            {initials || 'S'}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-bold text-slate-800 truncate">
                {fullName || 'Siswa Baru'}
              </h3>
              {badge && (
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${badge.bg} ${badge.text}`}>
                  Status: {badge.label}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-slate-600 mt-2">
              <span className="inline-flex items-center gap-1.5 truncate">
                <Mail className="h-4 w-4 text-slate-400 flex-shrink-0" />
                {email}
              </span>
              {applicant?.registration_number && (
                <span className="inline-flex items-center gap-1.5 font-mono text-xs bg-slate-100 px-2 py-0.5 rounded">
                  <Hash className="h-3.5 w-3.5 text-slate-500" />
                  {applicant.registration_number}
                </span>
              )}
              {createdAt && (
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  Bergabung {new Date(createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Edit Informasi Profil */}
        <form onSubmit={handleSaveProfile} className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <User className="h-5 w-5 text-emerald-600" />
            <h3 className="text-lg font-semibold text-slate-800">Informasi Profil</h3>
          </div>

          {profileMsg && (
            <div
              className={`rounded-lg p-3.5 flex items-start gap-2.5 text-sm ${
                profileMsg.type === 'success'
                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border border-red-200 text-red-800'
              }`}
            >
              {profileMsg.type === 'success' ? (
                <CheckCircle className="h-4 w-4 text-emerald-600 flex-shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="h-4 w-4 text-red-600 flex-shrink-0 mt-0.5" />
              )}
              <span>{profileMsg.text}</span>
            </div>
          )}

          <div>
            <label htmlFor="profileEmail" className="block text-sm font-medium text-slate-700 mb-1.5">
              Email
            </label>
            <input
              id="profileEmail"
              type="email"
              value={email}
              disabled
              className="w-full px-4 py-2.5 border border-slate-200 bg-slate-50 text-slate-500 rounded-lg cursor-not-allowed text-sm"
            />
          </div>

          <div>
            <label htmlFor="profileFullName" className="block text-sm font-medium text-slate-700 mb-1.5">
              Nama Lengkap *
            </label>
            <input
              id="profileFullName"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nama lengkap Anda"
              className="w-full px-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-sm"
            />
          </div>

          <div>
            <label htmlFor="profilePhone" className="block text-sm font-medium text-slate-700 mb-1.5">
              Nomor HP / WhatsApp
            </label>
            <div className="relative">
              <Phone className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="profilePhone"
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="08123456789 atau 628123456789"
                className="w-full pl-10 pr-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none text-sm"
              />
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Digunakan untuk menerima notifikasi status pendaftaran & ujian via WhatsApp.
            </p>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="w-full sm:w-auto px-5 py-2.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors disabled:opacity-50 font-medium inline-flex items-center justify-center gap-2 text-sm"
          >
            {savingProfile ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {savingProfile ? 'Menyimpan...' : 'Simpan Profil'}
          </button>
        </form>

        {/* Ubah Password */}
        <form onSubmit={handleChangePassword} className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <Lock className="h-5 w-5 text-blue-600" />
            <h3 className="text-lg font-semibold text-slate-800">Ubah Password</h3>
          </div>

          {passwordMsg && (
            <div
              className={`rounded-lg p-3.5 flex items-start gap-2.5 text-sm ${
                passwordMsg.type === 'success'
                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border border-red-200 text-red-800'
              }`}
            >
              {passwordMsg.type === 'success' ? (
                <CheckCircle className="h-4 w-4 text-emerald-600 flex-shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="h-4 w-4 text-red-600 flex-shrink-0 mt-0.5" />
              )}
              <span>{passwordMsg.text}</span>
            </div>
          )}

          <div>
            <label htmlFor="newPassword" className="block text-sm font-medium text-slate-700 mb-1.5">
              Password Baru
            </label>
            <div className="relative">
              <input
                id="newPassword"
                type={showNewPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="w-full px-4 py-2.5 pr-11 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                aria-label={showNewPassword ? 'Sembunyikan password' : 'Tampilkan password'}
              >
                {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="confirmNewPassword" className="block text-sm font-medium text-slate-700 mb-1.5">
              Konfirmasi Password Baru
            </label>
            <div className="relative">
              <input
                id="confirmNewPassword"
                type={showConfirmPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ulangi password baru"
                className="w-full px-4 py-2.5 pr-11 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                aria-label={showConfirmPassword ? 'Sembunyikan konfirmasi password' : 'Tampilkan konfirmasi password'}
              >
                {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingPassword}
            className="w-full sm:w-auto px-5 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 font-medium inline-flex items-center justify-center gap-2 text-sm"
          >
            {savingPassword ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
            {savingPassword ? 'Memperbarui...' : 'Perbarui Password'}
          </button>
        </form>
      </div>
    </div>
  );
};
