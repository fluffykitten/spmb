import React, { useEffect, useState } from 'react';
import { Edit2, Loader2, Plus, Trash2, X } from 'lucide-react';
import {
  deleteDocumentRequirement,
  DocumentRequirement,
  fetchAllDocumentRequirements,
  formatAllowedFormatsLabel,
  saveDocumentRequirement,
} from '../../lib/studentDocuments';
import { ConfirmDialog } from '../shared/ConfirmDialog';

const FORMAT_OPTIONS = [
  { mime: 'application/pdf', label: 'PDF (.pdf)' },
  { mime: 'image/jpeg', label: 'JPG / JPEG' },
  { mime: 'image/png', label: 'PNG' },
];

export const DocumentRequirementsManager: React.FC = () => {
  const [items, setItems] = useState<DocumentRequirement[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<DocumentRequirement | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isRequired, setIsRequired] = useState(true);
  const [allowedFormats, setAllowedFormats] = useState<string[]>([
    'application/pdf',
    'image/jpeg',
    'image/png',
  ]);
  const [maxSizeMb, setMaxSizeMb] = useState(5);
  const [displayOrder, setDisplayOrder] = useState(1);
  const [isActive, setIsActive] = useState(true);

  const loadRequirements = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const data = await fetchAllDocumentRequirements();
      setItems(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat syarat berkas');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRequirements();
  }, []);

  const openCreateModal = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setIsRequired(true);
    setAllowedFormats(['application/pdf', 'image/jpeg', 'image/png']);
    setMaxSizeMb(5);
    setDisplayOrder(items.length + 1);
    setIsActive(true);
    setShowModal(true);
  };

  const openEditModal = (req: DocumentRequirement) => {
    setEditing(req);
    setName(req.name);
    setDescription(req.description || '');
    setIsRequired(req.is_required);
    setAllowedFormats(
      req.allowed_formats?.length ? req.allowed_formats : ['application/pdf', 'image/jpeg', 'image/png'],
    );
    setMaxSizeMb(req.max_size_mb || 5);
    setDisplayOrder(req.display_order || 0);
    setIsActive(req.is_active);
    setShowModal(true);
  };

  const toggleFormat = (mime: string) => {
    setAllowedFormats((prev) =>
      prev.includes(mime) ? prev.filter((f) => f !== mime) : [...prev, mime],
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg('Nama berkas wajib diisi.');
      return;
    }
    if (allowedFormats.length === 0) {
      setErrorMsg('Pilih minimal 1 format file yang diperbolehkan.');
      return;
    }

    try {
      setSaving(true);
      setErrorMsg(null);
      await saveDocumentRequirement({
        id: editing?.id,
        name,
        description,
        is_required: isRequired,
        allowed_formats: allowedFormats,
        max_size_mb: maxSizeMb,
        display_order: displayOrder,
        is_active: isActive,
      });
      setShowModal(false);
      await loadRequirements();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan syarat berkas');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteId) return;
    try {
      setErrorMsg(null);
      await deleteDocumentRequirement(deleteId);
      setDeleteId(null);
      await loadRequirements();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus syarat berkas');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-xl border border-slate-200 p-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Daftar Syarat Berkas Pendaftaran</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Atur dokumen yang harus diunggah oleh calon siswa pada menu Upload Berkas.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          Tambah Syarat Berkas
        </button>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600 mx-auto" />
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-sm text-slate-500">
          Belum ada syarat berkas. Klik &quot;Tambah Syarat Berkas&quot; untuk menambahkan.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((req) => (
            <div
              key={req.id}
              className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-mono text-slate-400 tabular-nums">
                    #{req.display_order}
                  </span>
                  <h3 className="font-bold text-slate-900">{req.name}</h3>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                      req.is_required ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {req.is_required ? 'Wajib' : 'Opsional'}
                  </span>
                  {!req.is_active && (
                    <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-500">
                      Nonaktif
                    </span>
                  )}
                </div>
                {req.description && <p className="text-xs text-slate-600">{req.description}</p>}
                <p className="text-xs text-slate-500 tabular-nums">
                  Format: {formatAllowedFormatsLabel(req.allowed_formats)} · Maksimal{' '}
                  {req.max_size_mb} MB
                </p>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => openEditModal(req)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100"
                >
                  <Edit2 className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteId(req.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-red-50 text-red-700 rounded-lg hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white rounded-xl max-w-lg w-full p-6 space-y-4 border border-slate-200 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-lg font-bold text-slate-900">
                {editing ? 'Edit Syarat Berkas' : 'Tambah Syarat Berkas'}
              </h4>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Berkas <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Kartu Keluarga (KK)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Keterangan / Petunjuk Upload
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Petunjuk singkat untuk siswa/orang tua..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Format File Diperbolehkan
              </label>
              <div className="flex flex-wrap gap-3">
                {FORMAT_OPTIONS.map((opt) => (
                  <label key={opt.mime} className="inline-flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={allowedFormats.includes(opt.mime)}
                      onChange={() => toggleFormat(opt.mime)}
                      className="rounded"
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Maksimal Ukuran (MB)
                </label>
                <input
                  type="number"
                  min={1}
                  max={25}
                  value={maxSizeMb}
                  onChange={(e) => setMaxSizeMb(Number(e.target.value) || 5)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Urutan</label>
                <input
                  type="number"
                  min={0}
                  value={displayOrder}
                  onChange={(e) => setDisplayOrder(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-5 pt-1">
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={isRequired}
                  onChange={(e) => setIsRequired(e.target.checked)}
                  className="rounded"
                />
                Wajib Diunggah Siswa
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded"
                />
                Aktif Ditampilkan
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteId)}
        title="Hapus Syarat Berkas?"
        message="Menghapus syarat berkas ini juga akan menghapus seluruh riwayat unggahan siswa untuk syarat tersebut. Lanjutkan?"
        confirmText="Ya, Hapus"
        cancelText="Batal"
        variant="danger"
        onConfirm={handleDeleteConfirm}
        onClose={() => setDeleteId(null)}
      />
    </div>
  );
};
