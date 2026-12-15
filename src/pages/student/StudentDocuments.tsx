import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FileText,
  Loader2,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { supabase } from '../../lib/supabase';
import {
  deleteStudentDocumentSubmission,
  DocumentRequirement,
  fetchUserSubmissionsWithRequirements,
  formatAllowedFormatsLabel,
  formatBytes,
  getStudentUploadSignedUrl,
  StudentDocumentSubmission,
  uploadStudentDocument,
} from '../../lib/studentDocuments';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog';

interface RequirementWithSubmission {
  requirement: DocumentRequirement;
  submission: StudentDocumentSubmission | null;
}

export const StudentDocuments: React.FC = () => {
  const { user } = useAuth();
  const { isEditorial } = useTheme();
  const [items, setItems] = useState<RequirementWithSubmission[]>([]);
  const [applicantId, setApplicantId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploadingReqId, setUploadingReqId] = useState<string | null>(null);
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StudentDocumentSubmission | null>(null);
  const fileInputsRef = useRef<Record<string, HTMLInputElement | null>>({});

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      setErrorMsg(null);
      const [rows, appRes] = await Promise.all([
        fetchUserSubmissionsWithRequirements(user.id),
        supabase.from('applicants').select('id').eq('user_id', user.id).maybeSingle(),
      ]);
      setItems(rows);
      setApplicantId(appRes.data?.id || null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat daftar berkas persyaratan');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const stats = useMemo(() => {
    const required = items.filter((i) => i.requirement.is_required);
    const requiredUploaded = required.filter((i) => i.submission !== null).length;
    const approved = items.filter((i) => i.submission?.status === 'approved').length;
    const revision = items.filter((i) => i.submission?.status === 'revision_requested').length;
    const pending = items.filter((i) => i.submission?.status === 'pending').length;

    return {
      requiredTotal: required.length,
      requiredUploaded,
      approved,
      revision,
      pending,
    };
  }, [items]);

  const handleFileSelected = async (
    item: RequirementWithSubmission,
    file: File | null,
  ) => {
    if (!user || !file) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      setUploadingReqId(item.requirement.id);
      await uploadStudentDocument({
        userId: user.id,
        applicantId,
        requirement: item.requirement,
        file,
        existingFilePath: item.submission?.file_path || null,
      });
      setSuccessMsg(`Berkas "${item.requirement.name}" berhasil diunggah dan menunggu verifikasi panitia.`);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengunggah berkas');
    } finally {
      setUploadingReqId(null);
      const inputEl = fileInputsRef.current[item.requirement.id];
      if (inputEl) inputEl.value = '';
    }
  };

  const handlePreview = async (submission: StudentDocumentSubmission) => {
    try {
      setPreviewLoadingId(submission.id);
      const url = await getStudentUploadSignedUrl(submission.file_path, 3600);
      if (!url) {
        setErrorMsg('Gagal membuka pratinjau file.');
        return;
      }
      window.open(url, '_blank', 'noopener,noreferrer');
    } finally {
      setPreviewLoadingId(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    try {
      setErrorMsg(null);
      await deleteStudentDocumentSubmission(deleteTarget);
      setDeleteTarget(null);
      setSuccessMsg('Berkas berhasil dihapus.');
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus berkas');
    }
  };

  const renderStatusBadge = (submission: StudentDocumentSubmission | null) => {
    if (!submission) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border border-[#E5E5E5] bg-slate-100 text-slate-700">
          <span className="h-1.5 w-1.5 rounded-full bg-neutral-400" />
          Belum Diunggah
        </span>
      );
    }
    if (submission.status === 'approved') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border border-[#E5E5E5] bg-emerald-50 text-emerald-700">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
          Disetujui
        </span>
      );
    }
    if (submission.status === 'revision_requested') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border border-[#E5E5E5] bg-red-50 text-red-700">
          <span className="h-1.5 w-1.5 rounded-full bg-red-600" />
          Perlu Upload Ulang
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border border-[#E5E5E5] bg-amber-50 text-amber-700">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
        Menunggu Verifikasi
      </span>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-80">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
      </div>
    );
  }

  return (
    <div className={isEditorial ? 'max-w-3xl mx-auto space-y-6' : 'max-w-4xl mx-auto space-y-6'}>
      <div className={isEditorial ? 'pb-4 border-b border-[#E5E5E5]' : ''}>
        <h1 className="text-2xl font-bold text-slate-900">Upload Berkas Persyaratan</h1>
        <p className="text-sm text-slate-600 mt-1">
          Unggah dokumen persyaratan pendaftaran sesuai format yang ditentukan. Berkas yang diminta
          revisi dapat langsung diganti meskipun formulir sudah dikirim.
        </p>
      </div>

      {/* Progress & Status Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-slate-800">
            Kelengkapan Berkas Wajib
          </span>
          <span className="text-sm font-bold text-slate-900 tabular-nums">
            {stats.requiredUploaded} / {stats.requiredTotal} berkas wajib
          </span>
        </div>
        <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-blue-600 transition-all"
            style={{
              width: `${
                stats.requiredTotal > 0
                  ? Math.round((stats.requiredUploaded / stats.requiredTotal) * 100)
                  : 100
              }%`,
            }}
          />
        </div>
        <div className="flex flex-wrap gap-3 pt-1 text-xs text-slate-600 tabular-nums">
          <span>Disetujui: <strong>{stats.approved}</strong></span>
          <span>Menunggu Verifikasi: <strong>{stats.pending}</strong></span>
          {stats.revision > 0 && (
            <span className="text-red-700 font-medium">
              Perlu Upload Ulang: <strong>{stats.revision}</strong>
            </span>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 flex items-start gap-2.5">
          <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-start gap-2.5">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 flex-shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Belum ada daftar berkas persyaratan yang diatur oleh panitia.
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const { requirement, submission } = item;
            const isUploading = uploadingReqId === requirement.id;
            const isApproved = submission?.status === 'approved';
            const isRevision = submission?.status === 'revision_requested';
            const acceptAttr = (requirement.allowed_formats || []).join(',');
            const formatText = formatAllowedFormatsLabel(requirement.allowed_formats);

            return (
              <div
                key={requirement.id}
                className={`bg-white border rounded-xl p-5 space-y-4 ${
                  isRevision ? 'border-red-300' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-slate-900">{requirement.name}</h2>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                          requirement.is_required
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {requirement.is_required ? 'Wajib' : 'Opsional'}
                      </span>
                    </div>
                    {requirement.description && (
                      <p className="text-xs text-slate-600">{requirement.description}</p>
                    )}
                    <p className="text-xs text-slate-500 tabular-nums">
                      Format: {formatText} · Maksimal {requirement.max_size_mb} MB
                    </p>
                  </div>

                  <div className="flex-shrink-0">{renderStatusBadge(submission)}</div>
                </div>

                {isRevision && (
                  <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 space-y-1">
                    <p className="font-semibold">Diminta Upload Ulang oleh Panitia</p>
                    <p className="text-red-800 whitespace-pre-wrap">
                      {submission?.admin_notes ||
                        'Silakan unggah ulang file yang lebih jelas dan sesuai ketentuan.'}
                    </p>
                  </div>
                )}

                <input
                  ref={(el) => {
                    fileInputsRef.current[requirement.id] = el;
                  }}
                  type="file"
                  accept={acceptAttr}
                  className="hidden"
                  onChange={(e) =>
                    handleFileSelected(item, e.target.files?.[0] || null)
                  }
                />

                {submission ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-9 w-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center flex-shrink-0">
                        <FileText className="h-4 w-4 text-slate-600" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {submission.file_name}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {formatBytes(submission.file_size)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => handlePreview(submission)}
                        disabled={previewLoadingId === submission.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-100"
                      >
                        {previewLoadingId === submission.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                        Lihat File
                      </button>

                      {!isApproved && (
                        <button
                          type="button"
                          onClick={() => fileInputsRef.current[requirement.id]?.click()}
                          disabled={isUploading}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
                        >
                          {isUploading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Upload className="h-3.5 w-3.5" />
                          )}
                          {isUploading ? 'Mengunggah...' : 'Ganti File'}
                        </button>
                      )}

                      {submission.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(submission)}
                          disabled={isUploading}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white border border-red-200 text-red-600 rounded-lg hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputsRef.current[requirement.id]?.click()}
                    disabled={isUploading}
                    className="w-full border border-dashed border-slate-300 hover:border-slate-500 bg-slate-50/70 hover:bg-slate-50 rounded-lg p-6 text-center transition-colors disabled:opacity-50"
                  >
                    {isUploading ? (
                      <div className="flex items-center justify-center gap-2 text-sm text-slate-700">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Mengunggah berkas...</span>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <Upload className="h-6 w-6 text-slate-400 mx-auto" />
                        <p className="text-sm font-medium text-slate-800">
                          Klik untuk memilih & mengunggah {requirement.name}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {formatText} · Maksimal {requirement.max_size_mb} MB
                        </p>
                      </div>
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Hapus Berkas Unggahan?"
        message="File yang sudah diunggah akan dihapus. Anda dapat mengunggah ulang kapan saja sebelum disetujui panitia."
        confirmText="Ya, Hapus"
        cancelText="Batal"
        variant="danger"
        onConfirm={handleDeleteConfirm}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
};
