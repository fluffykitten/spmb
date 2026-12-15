import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FileText,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  AdminSubmissionRow,
  DocumentSubmissionStatus,
  fetchAdminDocumentSubmissions,
  formatBytes,
  getStudentUploadSignedUrl,
  reviewStudentDocumentSubmission,
} from '../../lib/studentDocuments';

type StatusFilter = 'all' | DocumentSubmissionStatus;

export const StudentDocumentsVerificationTab: React.FC = () => {
  const { user } = useAuth();
  const [rows, setRows] = useState<AdminSubmissionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<StatusFilter>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [revisionModalRow, setRevisionModalRow] = useState<AdminSubmissionRow | null>(null);
  const [revisionNotes, setRevisionNotes] = useState('');
  const [previewModal, setPreviewModal] = useState<{
    title: string;
    url: string;
    mimeType: string;
  } | null>(null);

  const loadSubmissions = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const data = await fetchAdminDocumentSubmissions();
      setRows(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat daftar berkas siswa');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSubmissions();
  }, []);

  const counts = useMemo(
    () => ({
      all: rows.length,
      pending: rows.filter((r) => r.status === 'pending').length,
      revision_requested: rows.filter((r) => r.status === 'revision_requested').length,
      approved: rows.filter((r) => r.status === 'approved').length,
    }),
    [rows],
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      if (filter !== 'all' && r.status !== filter) return false;
      if (!q) return true;
      return (
        r.student_name.toLowerCase().includes(q) ||
        (r.registration_number || '').toLowerCase().includes(q) ||
        (r.requirement?.name || '').toLowerCase().includes(q) ||
        r.file_name.toLowerCase().includes(q)
      );
    });
  }, [rows, filter, searchQuery]);

  const handlePreview = async (row: AdminSubmissionRow) => {
    setBusyId(row.id);
    try {
      const url = await getStudentUploadSignedUrl(row.file_path, 3600);
      if (!url) {
        setErrorMsg('Gagal membuat tautan pratinjau file.');
        return;
      }
      if (row.mime_type.startsWith('image/')) {
        setPreviewModal({
          title: `${row.student_name} - ${row.requirement?.name || row.file_name}`,
          url,
          mimeType: row.mime_type,
        });
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleApprove = async (row: AdminSubmissionRow) => {
    if (!user) return;
    try {
      setBusyId(row.id);
      setErrorMsg(null);
      setNoticeMsg(null);
      await reviewStudentDocumentSubmission({
        submissionId: row.id,
        reviewerUserId: user.id,
        status: 'approved',
      });
      setNoticeMsg(`Berkas "${row.requirement?.name || row.file_name}" milik ${row.student_name} disetujui.`);
      await loadSubmissions();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyetujui berkas');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !revisionModalRow) return;
    if (!revisionNotes.trim()) {
      setErrorMsg('Tuliskan alasan / catatan revisi untuk siswa.');
      return;
    }

    try {
      setBusyId(revisionModalRow.id);
      setErrorMsg(null);
      setNoticeMsg(null);
      await reviewStudentDocumentSubmission({
        submissionId: revisionModalRow.id,
        reviewerUserId: user.id,
        status: 'revision_requested',
        adminNotes: revisionNotes.trim(),
        applicantId: revisionModalRow.applicant_id,
        notifyStudentPhone: revisionModalRow.student_phone,
        studentName: revisionModalRow.student_name,
        documentName: revisionModalRow.requirement?.name || revisionModalRow.file_name,
      });
      setNoticeMsg(
        `Permintaan upload ulang dikirim untuk ${revisionModalRow.student_name}.`,
      );
      setRevisionModalRow(null);
      setRevisionNotes('');
      await loadSubmissions();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengirim permintaan upload ulang');
    } finally {
      setBusyId(null);
    }
  };

  const renderStatusPill = (status: DocumentSubmissionStatus) => {
    if (status === 'approved') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
          Disetujui
        </span>
      );
    }
    if (status === 'revision_requested') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-red-50 text-red-700 border border-red-200">
          <span className="h-1.5 w-1.5 rounded-full bg-red-600" />
          Perlu Upload Ulang
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
        Menunggu Verifikasi
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {errorMsg && (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800 flex items-start gap-2">
          <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {noticeMsg && (
        <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-start gap-2">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 flex-shrink-0" />
          <span>{noticeMsg}</span>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'pending', label: `Menunggu (${counts.pending})` },
              { id: 'revision_requested', label: `Upload Ulang (${counts.revision_requested})` },
              { id: 'approved', label: `Disetujui (${counts.approved})` },
              { id: 'all', label: `Semua (${counts.all})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors tabular-nums ${
                filter === t.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 md:w-64">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari siswa, no. daftar, berkas..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <button
            type="button"
            onClick={loadSubmissions}
            disabled={loading}
            className="p-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50"
            title="Refresh"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600 mx-auto" />
          <p className="text-sm text-slate-500 mt-2">Memuat berkas unggahan siswa...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center">
          <FileText className="h-12 w-12 text-slate-300 mx-auto mb-3" />
          <p className="text-sm text-slate-600">Tidak ada berkas siswa pada filter ini.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((row) => (
            <div
              key={row.id}
              className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold text-slate-900">{row.student_name}</h3>
                  {row.registration_number && (
                    <span className="text-xs font-mono text-slate-500 tabular-nums">
                      {row.registration_number}
                    </span>
                  )}
                  {renderStatusPill(row.status)}
                </div>

                <p className="text-sm font-medium text-blue-700">
                  {row.requirement?.name || 'Berkas Persyaratan'}
                </p>
                <p className="text-xs text-slate-500 truncate tabular-nums">
                  File: {row.file_name} ({formatBytes(row.file_size)}) · Diunggah{' '}
                  {new Date(row.updated_at).toLocaleString('id-ID')}
                </p>

                {row.admin_notes && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-100 rounded px-2.5 py-1.5 mt-1">
                    Catatan revisi: {row.admin_notes}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => handlePreview(row)}
                  disabled={busyId === row.id}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Preview
                </button>

                {row.status !== 'approved' && (
                  <button
                    type="button"
                    onClick={() => handleApprove(row)}
                    disabled={busyId === row.id}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Setujui
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setRevisionModalRow(row);
                    setRevisionNotes(row.admin_notes || '');
                  }}
                  disabled={busyId === row.id}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Minta Upload Ulang
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Image Preview Modal */}
      {previewModal && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setPreviewModal(null)}
        >
          <div
            className="bg-white rounded-xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <h4 className="font-semibold text-slate-900 truncate text-sm">
                {previewModal.title}
              </h4>
              <div className="flex items-center gap-2">
                <a
                  href={previewModal.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-medium text-blue-600 hover:underline"
                >
                  Buka Tab Baru
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewModal(null)}
                  className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="p-4 overflow-auto flex-1 bg-slate-50 flex items-center justify-center">
              <img
                src={previewModal.url}
                alt={previewModal.title}
                className="max-h-[75vh] object-contain rounded"
              />
            </div>
          </div>
        </div>
      )}

      {/* Revision Notes Modal */}
      {revisionModalRow && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmRevision}
            className="bg-white rounded-xl max-w-md w-full p-6 space-y-4 border border-slate-200"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-lg font-bold text-slate-900">Minta Upload Ulang Berkas</h4>
              <button
                type="button"
                onClick={() => setRevisionModalRow(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="text-xs text-slate-600 space-y-0.5">
              <p>
                Siswa: <strong className="text-slate-900">{revisionModalRow.student_name}</strong>
              </p>
              <p>
                Berkas:{' '}
                <strong className="text-slate-900">
                  {revisionModalRow.requirement?.name || revisionModalRow.file_name}
                </strong>
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Alasan / Instruksi Perbaikan <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={3}
                required
                value={revisionNotes}
                onChange={(e) => setRevisionNotes(e.target.value)}
                placeholder="Contoh: Foto buram / terpotong di bagian nama, mohon foto ulang dengan cahaya terang."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {revisionModalRow.student_phone && (
                <p className="text-[11px] text-slate-500 mt-1">
                  Notifikasi WhatsApp otomatis akan dikirim ke {revisionModalRow.student_phone} (jika Fonnte aktif).
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRevisionModalRow(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busyId === revisionModalRow.id}
                className="px-4 py-2 text-sm font-semibold text-white bg-amber-600 rounded-lg hover:bg-amber-700 disabled:opacity-50"
              >
                {busyId === revisionModalRow.id ? 'Menyimpan...' : 'Kirim Permintaan Revisi'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
