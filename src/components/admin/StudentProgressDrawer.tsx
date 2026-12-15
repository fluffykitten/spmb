import React, { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabase';
import { sendWhatsAppNotification, sendWhatsAppGroupNotification } from '../../lib/whatsappNotification';
import { sendEmailNotification } from '../../lib/emailNotification';
import { MonitoringStatusBadge } from './MonitoringStatusBadge';
import type { MonitoringData } from './UserMonitoringTab';
import {
  X,
  FileText,
  MessageSquare,
  GraduationCap,
  Award,
  Wallet,
  Save,
  Loader2,
  AlertCircle,
  Sparkles,
  Phone,
  Mail
} from 'lucide-react';

interface StudentProgressDrawerProps {
  student: MonitoringData;
  wawancaraAutoScore?: { status: string; score: number } | null;
  onClose: () => void;
  onSaved: (message: string) => void;
  onOpenPayment: (paymentType: 'entrance_fee' | 'administration_fee') => void;
}

const FORM_OPTIONS = [
  { value: 'draft', label: 'Draft', activeClass: 'bg-slate-800 text-white border-slate-800' },
  { value: 'submitted', label: 'Terkirim', activeClass: 'bg-blue-600 text-white border-blue-600' },
  { value: 'reviewed', label: 'Direview', activeClass: 'bg-amber-500 text-white border-amber-500' },
  { value: 'approved', label: 'Diterima', activeClass: 'bg-emerald-600 text-white border-emerald-600' },
  { value: 'rejected', label: 'Ditolak', activeClass: 'bg-red-600 text-white border-red-600' }
];

const INTERVIEW_OPTIONS = [
  { value: 'not_scheduled', label: 'Belum Dijadwalkan', activeClass: 'bg-slate-800 text-white border-slate-800' },
  { value: 'scheduled', label: 'Dijadwalkan', activeClass: 'bg-blue-600 text-white border-blue-600' },
  { value: 'completed', label: 'Selesai', activeClass: 'bg-emerald-600 text-white border-emerald-600' },
  { value: 'rejected', label: 'Ditolak', activeClass: 'bg-red-600 text-white border-red-600' }
];

const EXAM_OPTIONS = [
  { value: 'not_assigned', label: 'Belum Ujian', activeClass: 'bg-slate-800 text-white border-slate-800' },
  { value: 'in_progress', label: 'Sedang Ujian', activeClass: 'bg-blue-600 text-white border-blue-600' },
  { value: 'completed', label: 'Lulus', activeClass: 'bg-emerald-600 text-white border-emerald-600' },
  { value: 'failed', label: 'Tidak Lulus', activeClass: 'bg-red-600 text-white border-red-600' }
];

const formatRupiah = (amount: number | null | undefined) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0
  }).format(Number(amount) || 0);

const parseScore = (raw: string): number | null => {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isNaN(num) ? null : num;
};

const computeAverageScore = (interviewRaw: string, examRaw: string): string => {
  const scores: number[] = [];
  const iScore = parseScore(interviewRaw);
  const eScore = parseScore(examRaw);
  if (iScore !== null) scores.push(iScore);
  if (eScore !== null) scores.push(eScore);
  if (scores.length === 0) return '';
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
  return Number.isInteger(avg) ? String(avg) : avg.toFixed(1);
};

export const StudentProgressDrawer: React.FC<StudentProgressDrawerProps> = ({
  student,
  wawancaraAutoScore,
  onClose,
  onSaved,
  onOpenPayment
}) => {
  const [formStatus, setFormStatus] = useState(student.form_status || 'draft');
  const [adminComments, setAdminComments] = useState(student.admin_comments || '');
  const [interviewStatus, setInterviewStatus] = useState(student.interview_status || 'not_scheduled');
  const [interviewScore, setInterviewScore] = useState(
    student.interview_score !== null && student.interview_score !== undefined
      ? String(student.interview_score)
      : ''
  );
  const [examStatus, setExamStatus] = useState(student.exam_status || 'not_assigned');
  const [examScore, setExamScore] = useState(
    student.exam_score !== null && student.exam_score !== undefined
      ? String(student.exam_score)
      : ''
  );
  const [finalScore, setFinalScore] = useState(
    student.final_score !== null && student.final_score !== undefined
      ? String(student.final_score)
      : ''
  );
  const [finalScoreManual, setFinalScoreManual] = useState(
    student.final_score !== null && student.final_score !== undefined
  );
  const [sendWhatsApp, setSendWhatsApp] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!finalScoreManual) {
      setFinalScore(computeAverageScore(interviewScore, examScore));
    }
  }, [interviewScore, examScore, finalScoreManual]);

  const validateScore = (label: string, raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const num = Number(trimmed);
    if (Number.isNaN(num) || num < 0 || num > 100) {
      throw new Error(`${label} harus berupa angka antara 0 dan 100.`);
    }
    return Math.round(num * 100) / 100;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!student.applicant_id) {
      setErrorMsg('Data pendaftar belum tersedia untuk siswa ini.');
      return;
    }

    try {
      setSaving(true);
      setErrorMsg(null);

      const parsedInterviewScore = validateScore('Nilai Wawancara', interviewScore);
      const parsedExamScore = validateScore('Nilai Ujian', examScore);
      const parsedFinalScore = validateScore('Nilai Akhir', finalScore);

      const { error: updateError } = await supabase
        .from('applicants')
        .update({
          status: formStatus,
          admin_comments: adminComments.trim() || null,
          interview_status: interviewStatus,
          interview_score: parsedInterviewScore,
          exam_status: examStatus,
          exam_score: parsedExamScore,
          final_score: parsedFinalScore,
          updated_at: new Date().toISOString()
        })
        .eq('id', student.applicant_id);

      if (updateError) throw updateError;

      const statusChanged = formStatus !== (student.form_status || 'draft');
      if (statusChanged && ['approved', 'rejected', 'draft'].includes(formStatus)) {
        const groupTemplateMap: Record<string, string> = {
          approved: 'group_status_approved',
          rejected: 'group_status_rejected',
          draft: 'group_status_revision'
        };
        const groupTemplateKey = groupTemplateMap[formStatus];
        if (groupTemplateKey) {
          sendWhatsAppGroupNotification({
            templateKey: groupTemplateKey,
            applicantId: student.applicant_id,
            variables: {
              nama_lengkap: student.full_name || 'Calon Siswa',
              registration_number: student.registration_number || 'Belum tersedia',
              admin_comments: adminComments.trim() || 'Mohon periksa kembali data Anda.'
            }
          }).catch((grpErr) => {
            console.warn('[StudentProgressDrawer] Group WhatsApp send failed:', grpErr);
          });
        }
      }

      if (sendWhatsApp && statusChanged && (student.phone_number || student.email)) {
        const templateMap: Record<string, string> = {
          approved: 'application_approved',
          rejected: 'application_rejected',
          draft: 'application_needs_revision'
        };
        const templateKey = templateMap[formStatus];
        if (templateKey) {
          const notifVars = {
            nama_lengkap: student.full_name || 'Calon Siswa',
            registration_number: student.registration_number || '-',
            admin_comments: adminComments.trim() || 'Silakan cek portal SPMB Anda.'
          };
          if (student.phone_number) {
            sendWhatsAppNotification({
              phone: student.phone_number,
              templateKey,
              applicantId: student.applicant_id,
              variables: notifVars
            }).catch((waErr) => {
              console.warn('[StudentProgressDrawer] WhatsApp send failed:', waErr);
            });
          }
          if (student.email) {
            sendEmailNotification({
              to: student.email,
              templateKey,
              variables: notifVars,
              recipientType: 'student'
            }).catch((emailErr) => {
              console.warn('[StudentProgressDrawer] Email send failed:', emailErr);
            });
          }
        }
      }

      onSaved(`Progres ${student.full_name || 'siswa'} berhasil disimpan.`);
    } catch (err: any) {
      console.error('[StudentProgressDrawer] Save error:', err);
      setErrorMsg(err?.message || 'Gagal menyimpan progres siswa.');
    } finally {
      setSaving(false);
    }
  };

  const handleAutoCalculateFinal = () => {
    setFinalScoreManual(false);
    setFinalScore(computeAverageScore(interviewScore, examScore));
  };

  const renderPillGroup = (
    options: { value: string; label: string; activeClass: string }[],
    current: string,
    onSelect: (val: string) => void
  ) => (
    <div className="flex flex-wrap gap-2">
      {options.map((opt) => {
        const active = current === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onSelect(opt.value)}
            className={`px-3.5 py-2 rounded-lg text-sm font-medium border transition-all ${
              active
                ? `${opt.activeClass} shadow-sm`
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm">
      <div className="w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col">
        <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-4 bg-slate-50">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-xl font-bold text-slate-800">{student.full_name || 'Calon Siswa'}</h3>
              {student.registration_number && (
                <span className="px-2.5 py-0.5 bg-blue-100 text-blue-700 text-xs font-mono font-medium rounded-full">
                  {student.registration_number}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 mt-1.5">
              {student.email && (
                <span className="inline-flex items-center gap-1">
                  <Mail className="h-3.5 w-3.5" />
                  {student.email}
                </span>
              )}
              {student.phone_number && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3.5 w-3.5" />
                  {student.phone_number}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200/70 rounded-lg transition-colors"
            aria-label="Tutup panel"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form id="student-progress-form" onSubmit={handleSave} className="flex-1 overflow-y-auto p-6 space-y-6">
          {errorMsg && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-red-800">{errorMsg}</p>
            </div>
          )}

          {/* 1. Status Formulir */}
          <section className="bg-slate-50/70 border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-blue-100 text-blue-600 rounded-lg">
                <FileText className="h-4 w-4" />
              </div>
              <div>
                <h4 className="font-semibold text-slate-800">1. Status Formulir</h4>
                <p className="text-xs text-slate-500">Pilih status penerimaan pendaftaran siswa</p>
              </div>
            </div>

            {renderPillGroup(FORM_OPTIONS, formStatus, setFormStatus)}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Catatan Guru / Panitia (Opsional)
              </label>
              <textarea
                rows={2}
                value={adminComments}
                onChange={(e) => setAdminComments(e.target.value)}
                placeholder="Contoh: Berkas lengkap, atau tuliskan catatan revisi untuk siswa..."
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
          </section>

          {/* 2. Wawancara */}
          <section className="bg-slate-50/70 border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-purple-100 text-purple-600 rounded-lg">
                  <MessageSquare className="h-4 w-4" />
                </div>
                <div>
                  <h4 className="font-semibold text-slate-800">2. Wawancara</h4>
                  <p className="text-xs text-slate-500">Ubah status dan masukkan nilai wawancara (0–100)</p>
                </div>
              </div>
              {wawancaraAutoScore && wawancaraAutoScore.status === 'completed' && (
                <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-purple-50 border border-purple-200 rounded-lg text-xs text-purple-800">
                  <span>Nilai sesi: <strong>{wawancaraAutoScore.score.toFixed(1)}</strong></span>
                  <button
                    type="button"
                    onClick={() => {
                      setInterviewScore(wawancaraAutoScore.score.toFixed(1));
                      setInterviewStatus('completed');
                    }}
                    className="font-semibold underline hover:text-purple-900"
                  >
                    Pakai nilai sesi
                  </button>
                </div>
              )}
            </div>

            {renderPillGroup(INTERVIEW_OPTIONS, interviewStatus, setInterviewStatus)}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Nilai Wawancara (0–100)
              </label>
              <input
                type="number"
                step="0.1"
                min={0}
                max={100}
                value={interviewScore}
                onChange={(e) => setInterviewScore(e.target.value)}
                placeholder="Kosongkan jika belum dinilai"
                className="w-full sm:w-56 px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-base font-medium focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
          </section>

          {/* 3. Ujian */}
          <section className="bg-slate-50/70 border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-amber-100 text-amber-600 rounded-lg">
                  <GraduationCap className="h-4 w-4" />
                </div>
                <div>
                  <h4 className="font-semibold text-slate-800">3. Ujian Masuk</h4>
                  <p className="text-xs text-slate-500">Status kelulusan dan nilai ujian (0–100)</p>
                </div>
              </div>
              {student.auto_exam_score !== null && student.auto_exam_score !== undefined && (
                <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                  <span>Nilai ujian online: <strong>{Number(student.auto_exam_score).toFixed(1)}</strong></span>
                  <button
                    type="button"
                    onClick={() => setExamScore(String(student.auto_exam_score))}
                    className="font-semibold underline hover:text-amber-950"
                  >
                    Pakai nilai online
                  </button>
                </div>
              )}
            </div>

            {renderPillGroup(EXAM_OPTIONS, examStatus, setExamStatus)}

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Nilai Ujian (0–100)
              </label>
              <input
                type="number"
                step="0.1"
                min={0}
                max={100}
                value={examScore}
                onChange={(e) => setExamScore(e.target.value)}
                placeholder="Kosongkan jika belum ada nilai"
                className="w-full sm:w-56 px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-base font-medium focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
          </section>

          {/* 4. Nilai Akhir */}
          <section className="bg-slate-50/70 border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-emerald-100 text-emerald-600 rounded-lg">
                  <Award className="h-4 w-4" />
                </div>
                <div>
                  <h4 className="font-semibold text-slate-800">4. Nilai Akhir</h4>
                  <p className="text-xs text-slate-500">
                    Otomatis dihitung dari rata-rata nilai wawancara & ujian yang terisi
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleAutoCalculateFinal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-medium hover:bg-emerald-100 transition-colors"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Hitung Otomatis
              </button>
            </div>

            <div className="flex items-center gap-3">
              <input
                type="number"
                step="0.1"
                min={0}
                max={100}
                value={finalScore}
                onChange={(e) => {
                  setFinalScoreManual(true);
                  setFinalScore(e.target.value);
                }}
                placeholder="Belum ada"
                className="w-full sm:w-56 px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-base font-semibold text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none"
              />
              {finalScoreManual && (
                <span className="text-xs text-slate-500">(Diisi manual)</span>
              )}
            </div>
          </section>

          {/* 5. Pembayaran */}
          <section className="bg-slate-50/70 border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-teal-100 text-teal-600 rounded-lg">
                <Wallet className="h-4 w-4" />
              </div>
              <div>
                <h4 className="font-semibold text-slate-800">5. Status Pembayaran</h4>
                <p className="text-xs text-slate-500">Klik "Catat / Ubah" untuk mencatat cicilan atau pelunasan</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-sm font-medium text-slate-700">Uang Masuk</span>
                    <MonitoringStatusBadge status={student.entrance_fee_status} type="payment" />
                  </div>
                  <div className="text-xs text-slate-600">
                    {formatRupiah(student.entrance_fee_paid)} / {formatRupiah(student.entrance_fee_total)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenPayment('entrance_fee')}
                  className="w-full px-3 py-2 text-sm font-medium bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-lg transition-colors"
                >
                  Catat / Ubah
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-sm font-medium text-slate-700">Biaya Administrasi</span>
                    <MonitoringStatusBadge status={student.administration_fee_status} type="payment" />
                  </div>
                  <div className="text-xs text-slate-600">
                    {formatRupiah(student.administration_fee_paid)} / {formatRupiah(student.administration_fee_total)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenPayment('administration_fee')}
                  className="w-full px-3 py-2 text-sm font-medium bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-lg transition-colors"
                >
                  Catat / Ubah
                </button>
              </div>
            </div>
          </section>
        </form>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 space-y-3">
          <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={sendWhatsApp}
              disabled={!student.phone_number && !student.email}
              onChange={(e) => setSendWhatsApp(e.target.checked)}
              className="h-4 w-4 text-blue-600 border-slate-300 rounded disabled:opacity-50"
            />
            <span>
              Kirim notifikasi (WhatsApp & Email) ke siswa jika status formulir berubah
              {!student.phone_number && !student.email && (
                <span className="text-xs text-slate-400 ml-1">(Kontak tidak tersedia)</span>
              )}
            </span>
          </label>

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-5 py-2.5 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-100 transition-colors font-medium"
            >
              Batal
            </button>
            <button
              type="submit"
              form="student-progress-form"
              disabled={saving}
              className="px-6 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 font-medium inline-flex items-center gap-2"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Menyimpan...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  Simpan Perubahan
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
