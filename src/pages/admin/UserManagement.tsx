import React, { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { DataTable, Column } from '../../components/shared/DataTable';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog';
import {
  Plus,
  Edit2,
  Trash2,
  Key,
  Eye,
  EyeOff,
  Copy,
  Check,
  AlertCircle,
  CheckCircle,
  MessageCircle,
  RefreshCw,
} from 'lucide-react';

interface User {
  id: string;
  email: string;
  full_name: string;
  role: 'admin' | 'student';
  phone: string | null;
  is_active: boolean;
  created_at: string;
}

const generateSecurePassword = (length = 10): string => {
  const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const randomValues = new Uint32Array(length);
  crypto.getRandomValues(randomValues);
  let password = '';
  for (let i = 0; i < length; i++) {
    password += charset.charAt(randomValues[i] % charset.length);
  }
  return password;
};

const extractFunctionError = async (error: any, data: any): Promise<string> => {
  if (data?.error) {
    return String(data.error);
  }
  if (error?.context && typeof error.context.json === 'function') {
    try {
      const body = await error.context.json();
      if (body?.error) {
        return String(body.error);
      }
    } catch {
      // Ignore JSON parse failure on non-JSON response
    }
  }
  return error?.message || 'Terjadi kesalahan';
};

export const UserManagement: React.FC = () => {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [selectedRole, setSelectedRole] = useState<string>('all');
  const [createModal, setCreateModal] = useState(false);
  const [editModal, setEditModal] = useState<User | null>(null);
  const [passwordModal, setPasswordModal] = useState<{ user: User; password: string } | null>(null);
  const [deleteDialog, setDeleteDialog] = useState<{ isOpen: boolean; userId: string | null }>({
    isOpen: false,
    userId: null,
  });
  const [resetPasswordUser, setResetPasswordUser] = useState<User | null>(null);

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase.rpc('admin_get_all_profiles');

      if (error) {
        throw error;
      }

      setUsers((data || []) as User[]);
    } catch (error: any) {
      console.error('[UserManagement] Exception fetching users:', error);
      const message = error?.message || 'Gagal memuat daftar pengguna';
      if (message.includes('Admin only') || message.includes('Forbidden')) {
        setFeedback({ type: 'error', text: 'Akses ditolak. Memerlukan hak akses admin.' });
      } else {
        setFeedback({ type: 'error', text: 'Gagal memuat pengguna: ' + message });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (userId: string) => {
    try {
      setFeedback(null);
      const { data, error } = await supabase.functions.invoke('admin-users', {
        body: { action: 'delete', target_user_id: userId },
      });

      if (error || data?.error) {
        throw new Error(await extractFunctionError(error, data));
      }

      await fetchUsers();
      setFeedback({ type: 'success', text: 'Akun pengguna berhasil dihapus.' });
    } catch (error: any) {
      console.error('[UserManagement] Exception deleting user:', error);
      await fetchUsers();

      const msg = error?.message || 'Unknown error';
      if (msg.includes('Forbidden') || msg.includes('Admin')) {
        setFeedback({ type: 'error', text: 'Akses ditolak. Memerlukan hak akses admin.' });
      } else if (msg.includes('Cannot delete yourself')) {
        setFeedback({ type: 'error', text: 'Anda tidak dapat menghapus akun Anda sendiri.' });
      } else {
        setFeedback({ type: 'error', text: 'Gagal menghapus pengguna: ' + msg });
      }
    } finally {
      setDeleteDialog({ isOpen: false, userId: null });
    }
  };

  const filteredUsers =
    selectedRole === 'all' ? users : users.filter((u) => u.role === selectedRole);

  const columns: Column<User>[] = [
    {
      key: 'full_name',
      label: 'Nama',
      sortable: true,
      render: (item) => (
        <div>
          <div className="font-medium text-slate-800">{item.full_name || 'N/A'}</div>
          <div className="text-xs text-slate-500">{item.id.slice(0, 8)}...</div>
        </div>
      ),
    },
    {
      key: 'email',
      label: 'Email',
      sortable: true,
      render: (item) => <span className="text-slate-600">{item.email || 'N/A'}</span>,
    },
    {
      key: 'role',
      label: 'Role',
      sortable: true,
      render: (item) => (
        <span
          className={`px-2 py-1 rounded-full text-xs font-medium ${
            item.role === 'admin'
              ? 'bg-purple-100 text-purple-700'
              : 'bg-blue-100 text-blue-700'
          }`}
        >
          {item.role === 'admin' ? 'Admin' : 'Siswa'}
        </span>
      ),
    },
    {
      key: 'phone',
      label: 'Telepon / WA',
      render: (item) => <span className="text-slate-600">{item.phone || '-'}</span>,
    },
    {
      key: 'is_active',
      label: 'Status',
      sortable: true,
      render: (item) => (
        <span
          className={`px-2 py-1 rounded-full text-xs font-medium ${
            item.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
          }`}
        >
          {item.is_active ? 'Aktif' : 'Nonaktif'}
        </span>
      ),
    },
    {
      key: 'created_at',
      label: 'Dibuat',
      sortable: true,
      render: (item) =>
        new Date(item.created_at).toLocaleDateString('id-ID', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
    },
    {
      key: 'actions',
      label: 'Aksi',
      render: (item) => {
        const isSelf = currentUser?.id === item.id;
        return (
          <div className="flex items-center gap-2">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setEditModal(item);
              }}
              className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
              title="Edit Pengguna"
            >
              <Edit2 className="h-4 w-4" />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setResetPasswordUser(item);
              }}
              disabled={isSelf}
              className="p-2 text-amber-600 hover:bg-amber-50 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              title={
                isSelf
                  ? 'Gunakan menu Ganti Password di sidebar untuk akun sendiri'
                  : 'Reset Password'
              }
            >
              <Key className="h-4 w-4" />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setDeleteDialog({ isOpen: true, userId: item.id });
              }}
              disabled={isSelf}
              className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              title={isSelf ? 'Tidak dapat menghapus akun sendiri' : 'Hapus Pengguna'}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        );
      },
    },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-slate-600">Memuat daftar pengguna...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Manajemen Pengguna</h2>
          <p className="text-slate-600 mt-1">Kelola akun siswa dan administrator sistem</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => fetchUsers()}
            className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 transition-colors"
            title="Muat Ulang"
          >
            Muat Ulang
          </button>
          <button
            onClick={() => setCreateModal(true)}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
          >
            <Plus className="h-4 w-4" />
            Buat Akun Pengguna
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-lg p-4 border flex items-start gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle className="h-5 w-5 text-emerald-600 flex-shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
          )}
          <p className="text-sm">{feedback.text}</p>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        {[
          { key: 'all', label: 'Semua Pengguna', count: users.length },
          { key: 'admin', label: 'Admin', count: users.filter((u) => u.role === 'admin').length },
          { key: 'student', label: 'Siswa', count: users.filter((u) => u.role === 'student').length },
        ].map((filter) => (
          <button
            key={filter.key}
            onClick={() => setSelectedRole(filter.key)}
            className={`px-4 py-2 rounded-lg transition-colors ${
              selectedRole === filter.key
                ? 'bg-blue-600 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {filter.label} ({filter.count})
          </button>
        ))}
      </div>

      <DataTable
        data={filteredUsers}
        columns={columns}
        searchable={true}
        searchPlaceholder="Cari berdasarkan nama atau email..."
        emptyMessage="Tidak ada pengguna ditemukan"
      />

      <ConfirmDialog
        isOpen={deleteDialog.isOpen}
        onClose={() => setDeleteDialog({ isOpen: false, userId: null })}
        onConfirm={() => {
          if (deleteDialog.userId) {
            handleDelete(deleteDialog.userId);
          }
        }}
        title="Hapus Pengguna"
        message="Apakah Anda yakin ingin menghapus akun ini? Tindakan ini tidak dapat dibatalkan dan akan menghapus data terkait."
        confirmText="Hapus"
        variant="danger"
      />

      {resetPasswordUser && (
        <ResetPasswordModal
          user={resetPasswordUser}
          onClose={() => setResetPasswordUser(null)}
          onSuccess={(password) => {
            const target = resetPasswordUser;
            setResetPasswordUser(null);
            setPasswordModal({ user: target, password });
            setFeedback({
              type: 'success',
              text: `Password untuk ${target.email} berhasil direset.`,
            });
          }}
        />
      )}

      {createModal && (
        <CreateUserModal
          onClose={() => setCreateModal(false)}
          onPasswordGenerated={(user, password) => {
            setCreateModal(false);
            setPasswordModal({ user, password });
            setFeedback({
              type: 'success',
              text: `Akun ${user.role === 'admin' ? 'Admin' : 'Siswa'} (${user.email}) berhasil dibuat.`,
            });
            fetchUsers();
          }}
        />
      )}

      {editModal && (
        <EditUserModal
          user={editModal}
          isSelf={currentUser?.id === editModal.id}
          onClose={() => setEditModal(null)}
          onSuccess={(msg) => {
            setEditModal(null);
            if (msg) setFeedback({ type: 'success', text: msg });
            fetchUsers();
          }}
        />
      )}

      {passwordModal && (
        <PasswordDisplayModal
          user={passwordModal.user}
          password={passwordModal.password}
          onClose={() => setPasswordModal(null)}
        />
      )}
    </div>
  );
};

interface ResetPasswordModalProps {
  user: User;
  onClose: () => void;
  onSuccess: (password: string) => void;
}

const ResetPasswordModal: React.FC<ResetPasswordModalProps> = ({ user, onClose, onSuccess }) => {
  const [newPassword, setNewPassword] = useState(() => generateSecurePassword());
  const [showPassword, setShowPassword] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (newPassword.trim().length < 6) {
      setErrorMsg('Password minimal 6 karakter.');
      return;
    }

    try {
      setSaving(true);
      const { data, error } = await supabase.functions.invoke('admin-users', {
        body: {
          action: 'reset_password',
          target_user_id: user.id,
          new_password: newPassword.trim(),
        },
      });

      if (error || data?.error) {
        throw new Error(await extractFunctionError(error, data));
      }

      if (data && data.success) {
        onSuccess(data.new_password || newPassword.trim());
      } else {
        throw new Error('Gagal mereset password');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mereset password pengguna.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full">
        <div className="p-6 border-b border-slate-200">
          <h3 className="text-xl font-bold text-slate-800">Reset Password Pengguna</h3>
          <p className="text-sm text-slate-600 mt-1">
            {user.full_name} ({user.email})
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-start gap-2 text-sm text-red-800">
              <AlertCircle className="h-4 w-4 text-red-600 flex-shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900">
            Anda dapat menggunakan password acak atau mengetikkan password khusus yang mudah diingat
            oleh siswa/orang tua (minimal 6 karakter). Password lama akan langsung diganti.
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              Password Baru *
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  minLength={6}
                  required
                  className="w-full px-4 py-2 pr-10 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setNewPassword(generateSecurePassword())}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 text-sm"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Acak
              </button>
            </div>
          </div>

          <div className="pt-2 flex gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="flex-1 px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors disabled:opacity-50"
            >
              {saving ? 'Mereset...' : 'Reset Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface CreateUserModalProps {
  onClose: () => void;
  onPasswordGenerated: (user: User, password: string) => void;
}

const CreateUserModal: React.FC<CreateUserModalProps> = ({ onClose, onPasswordGenerated }) => {
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<'admin' | 'student'>('student');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const generateRandomPassword = () => {
    setPassword(generateSecurePassword());
    setShowPassword(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!email.trim() || !password || !fullName.trim()) {
      setFormError('Nama lengkap, email, dan password wajib diisi.');
      return;
    }

    if (password.length < 6) {
      setFormError('Password minimal 6 karakter.');
      return;
    }

    if (emailError) {
      setFormError('Perbaiki error email terlebih dahulu.');
      return;
    }

    setSaving(true);

    try {
      const { data, error } = await supabase.functions.invoke('admin-users', {
        body: {
          action: 'create',
          email: email.toLowerCase().trim(),
          password: password,
          full_name: fullName.trim(),
          role: role,
          phone: phone?.trim() || null,
        },
      });

      if (error || data?.error) {
        throw new Error(await extractFunctionError(error, data));
      }

      if (data && data.success) {
        const newUser: User = {
          id: data.user_id,
          email: data.email,
          full_name: data.full_name,
          role: data.role,
          phone: phone.trim() || null,
          is_active: true,
          created_at: new Date().toISOString(),
        };

        onPasswordGenerated(newUser, password);
      } else {
        throw new Error(data?.error || 'Gagal membuat akun');
      }
    } catch (error: any) {
      console.error('Error creating user:', error);
      const msg = error?.message || 'Terjadi kesalahan';
      const lower = msg.toLowerCase();

      if (
        lower.includes('already exists') ||
        lower.includes('already been registered') ||
        lower.includes('already registered')
      ) {
        setEmailError('Email ini sudah terdaftar di sistem.');
      } else if (msg.includes('Forbidden') || msg.includes('Admin')) {
        setFormError('Akses ditolak. Memerlukan hak akses admin.');
      } else {
        setFormError('Gagal membuat akun: ' + msg);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-slate-200">
          <h3 className="text-xl font-bold text-slate-800">Buat Akun Pengguna Baru</h3>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {formError && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-start gap-2 text-sm text-red-800">
              <AlertCircle className="h-4 w-4 text-red-600 flex-shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Nama Lengkap *</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nama lengkap siswa atau admin"
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Email *</label>
            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailError) setEmailError(null);
              }}
              placeholder="siswa@email.com"
              className={`w-full px-4 py-2 border rounded-lg focus:ring-2 outline-none ${
                emailError
                  ? 'border-red-300 focus:ring-red-500'
                  : 'border-slate-300 focus:ring-blue-500'
              }`}
              required
            />
            {emailError && <p className="text-sm text-red-600 mt-1">{emailError}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Nomor WhatsApp / HP</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="081234567890"
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Role *</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as 'admin' | 'student')}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none bg-white"
            >
              <option value="student">Siswa (Calon Peserta Didik)</option>
              <option value="admin">Admin (Panitia / Operator)</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Password *</label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={6}
                  placeholder="Minimal 6 karakter"
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <button
                type="button"
                onClick={generateRandomPassword}
                className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors text-sm"
              >
                Acak
              </button>
            </div>
          </div>

          <div className="pt-4 flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors"
              disabled={saving}
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || !!emailError}
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? 'Membuat...' : 'Buat Akun'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface EditUserModalProps {
  user: User;
  isSelf: boolean;
  onClose: () => void;
  onSuccess: (message?: string) => void;
}

const EditUserModal: React.FC<EditUserModalProps> = ({ user, isSelf, onClose, onSuccess }) => {
  const [fullName, setFullName] = useState(user.full_name);
  const [phone, setPhone] = useState(user.phone || '');
  const [role, setRole] = useState(user.role);
  const [isActive, setIsActive] = useState(user.is_active);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);

    try {
      const { error } = await supabase.rpc('admin_update_profile', {
        target_user_id: user.id,
        new_full_name: fullName.trim(),
        new_email: user.email,
        new_phone: phone.trim(),
        new_role: role,
        new_is_active: isActive,
      });

      if (error) {
        throw error;
      }

      if (!isSelf && isActive !== user.is_active) {
        supabase.functions
          .invoke('admin-users', {
            body: {
              action: 'set_ban',
              target_user_id: user.id,
              is_active: isActive,
            },
          })
          .catch((banErr) => {
            console.error('[EditUserModal] Best-effort set_ban failed:', banErr);
          });
      }

      onSuccess(`Data pengguna ${user.email} berhasil diperbarui.`);
    } catch (error: any) {
      console.error('[EditUserModal] Exception updating user:', error);
      const msg = error?.message || 'Terjadi kesalahan';

      if (msg.includes('Admin only') || msg.includes('Forbidden')) {
        setErrorMsg('Akses ditolak. Memerlukan hak akses admin.');
      } else if (msg.toLowerCase().includes('not found')) {
        onSuccess();
      } else {
        setErrorMsg('Gagal memperbarui pengguna: ' + msg);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full">
        <div className="p-6 border-b border-slate-200">
          <h3 className="text-xl font-bold text-slate-800">Edit Pengguna</h3>
          <p className="text-sm text-slate-600 mt-1">{user.email}</p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {errorMsg && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-start gap-2 text-sm text-red-800">
              <AlertCircle className="h-4 w-4 text-red-600 flex-shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Nama Lengkap</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Nomor WhatsApp / HP</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as 'admin' | 'student')}
              disabled={isSelf}
              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed bg-white"
            >
              <option value="student">Siswa</option>
              <option value="admin">Admin</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="is_active"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              disabled={isSelf}
              className="h-4 w-4 text-blue-600 border-slate-300 rounded disabled:opacity-50 disabled:cursor-not-allowed"
            />
            <label htmlFor="is_active" className="text-sm font-medium text-slate-700">
              Akun Aktif
            </label>
          </div>

          {isSelf && (
            <p className="text-xs text-slate-500">
              Anda tidak dapat mengubah role admin atau menonaktifkan akun Anda sendiri.
            </p>
          )}

          <div className="pt-4 flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors"
              disabled={saving}
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface PasswordDisplayModalProps {
  user: User;
  password: string;
  onClose: () => void;
}

const PasswordDisplayModal: React.FC<PasswordDisplayModalProps> = ({ user, password, onClose }) => {
  const [copiedPassword, setCopiedPassword] = useState(false);
  const [copiedFull, setCopiedFull] = useState(false);

  const loginUrl = `${window.location.origin}/login`;
  const fullMessage = `Halo ${user.full_name || 'Calon Siswa'}, berikut informasi login Portal SPMB Anda:\n\nLink Login: ${loginUrl}\nEmail: ${user.email}\nPassword: ${password}\n\nSilakan masuk dan segera ganti password Anda jika diperlukan.`;

  const waDigits = (user.phone || '').replace(/\D/g, '');
  const waHref = waDigits
    ? `https://wa.me/${waDigits.startsWith('0') ? `62${waDigits.slice(1)}` : waDigits}?text=${encodeURIComponent(fullMessage)}`
    : null;

  const copyPassword = () => {
    navigator.clipboard.writeText(password);
    setCopiedPassword(true);
    setTimeout(() => setCopiedPassword(false), 2000);
  };

  const copyFullMessage = () => {
    navigator.clipboard.writeText(fullMessage);
    setCopiedFull(true);
    setTimeout(() => setCopiedFull(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full">
        <div className="p-6 border-b border-slate-200">
          <h3 className="text-xl font-bold text-slate-800">Kredensial Akun</h3>
          <p className="text-sm text-slate-600 mt-1">
            {user.full_name} · {user.email}
          </p>
        </div>

        <div className="p-6 space-y-4">
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
            <p className="text-sm text-amber-900 font-medium mb-1">Penting!</p>
            <p className="text-xs text-amber-800">
              Password ini hanya ditampilkan satu kali. Pastikan Anda menyalin atau mengirimkannya
              kepada pengguna sebelum menutup jendela ini.
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
            <label className="block text-sm font-medium text-slate-700 mb-2">Password</label>
            <div className="flex items-center gap-2">
              <code className="flex-1 px-4 py-3 bg-white border border-slate-300 rounded-lg font-mono text-lg select-all">
                {password}
              </code>
              <button
                type="button"
                onClick={copyPassword}
                className="p-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                title="Salin Password"
              >
                {copiedPassword ? <Check className="h-5 w-5" /> : <Copy className="h-5 w-5" />}
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={copyFullMessage}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-slate-300 bg-white text-slate-700 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors"
            >
              {copiedFull ? (
                <>
                  <Check className="h-4 w-4 text-emerald-600" />
                  Info Login Tersalin
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  Salin Info Login Lengkap
                </>
              )}
            </button>

            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 text-white text-sm font-medium rounded-lg hover:bg-emerald-700 transition-colors"
              >
                <MessageCircle className="h-4 w-4" />
                Kirim via WhatsApp
              </a>
            )}
          </div>
        </div>

        <div className="p-6 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            Saya Sudah Menyimpan Password
          </button>
        </div>
      </div>
    </div>
  );
};
