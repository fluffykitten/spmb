import React, { useEffect, useState } from 'react';
import { FileEdit, AlertCircle, CheckCircle, Clock, Download, MessageSquare, Calendar, Video, MapPin, Edit2, DollarSign, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { supabase } from '../../lib/supabase';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { useStudentGenerations } from '../../hooks/useStudentGenerations';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';
import { PaymentInfoCard, PaymentSummaryCard } from '../../components/shared/PaymentComponents';
import { defaultFormSchema, FormField } from '../../lib/defaultFormSchema';
import {
  DocumentRequirement,
  fetchUserSubmissionsWithRequirements,
  StudentDocumentSubmission,
} from '../../lib/studentDocuments';

interface ApplicationData {
  id: string;
  status: string;
  interview_status?: string | null;
  dynamic_data: Record<string, any>;
  registration_number: string | null;
  admin_comments: string | null;
  commented_by: string | null;
  commented_at: string | null;
  created_at: string;
  updated_at: string;
}

function formatSafeDate(dateStr: string | null | undefined, pattern: string): string {
  if (!dateStr) return '-';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return '-';
  return format(parsed, pattern, { locale: localeId });
}

function formatSafeTimeRange(start?: string | null, end?: string | null): string {
  const s = start ? start.substring(0, 5) : '--:--';
  const e = end ? end.substring(0, 5) : '--:--';
  return `${s} - ${e}`;
}

interface InterviewRequest {
  id: string;
  proposed_date: string;
  proposed_time_start: string;
  proposed_time_end: string;
  proposed_type: 'online' | 'offline';
  status: 'pending_review' | 'revision_requested' | 'approved' | 'rejected' | 'completed' | 'cancelled';
  meeting_link: string | null;
  admin_notes: string | null;
  revision_requested_notes: string | null;
  rejection_reason: string | null;
  created_at: string;
}

interface PaymentRecord {
  id: string;
  payment_type: 'entrance_fee' | 'administration_fee';
  payment_status: string;
  total_amount: number;
  paid_amount: number;
  payment_date?: string;
  payment_method?: string;
  payment_notes?: string;
}

interface ExamResult {
  id: string;
  attempt_id: string;
  total_points: number;
  max_points: number;
  percentage: number;
  passed: boolean | null;
  grading_status: 'pending' | 'partial' | 'completed';
  created_at: string;
  attempt: {
    exam_id: string;
    attempt_number: number;
    submitted_at: string;
    exam: {
      title: string;
      passing_score: number;
    };
  };
}

export const StudentDashboard: React.FC = () => {
  const { user } = useAuth();
  const { isEditorial, isHeritage } = useTheme();
  const [application, setApplication] = useState<ApplicationData | null>(null);
  const [interviewRequest, setInterviewRequest] = useState<InterviewRequest | null>(null);
  const [paymentRecords, setPaymentRecords] = useState<PaymentRecord[]>([]);
  const [examResults, setExamResults] = useState<ExamResult[]>([]);
  const [batchName, setBatchName] = useState<string | null>(null);
  const [formSchema, setFormSchema] = useState<FormField[]>(defaultFormSchema);
  const [docChecklist, setDocChecklist] = useState<
    Array<{ requirement: DocumentRequirement; submission: StudentDocumentSubmission | null }>
  >([]);
  const [loading, setLoading] = useState(true);
  const { totalGenerated, totalDownloaded } = useStudentGenerations();

  useEffect(() => {
    fetchData();
  }, [user]);

  const fetchData = async () => {
    if (!user) return;

    try {
      const [appResult, schemaResult, docsChecklistResult] = await Promise.all([
        supabase
          .from('applicants')
          .select('*, registration_batches(name)')
          .eq('user_id', user.id)
          .maybeSingle(),
        supabase
          .from('form_schemas')
          .select('fields')
          .eq('name', 'application_form')
          .eq('is_active', true)
          .maybeSingle(),
        fetchUserSubmissionsWithRequirements(user.id).catch(() => []),
      ]);

      setDocChecklist(docsChecklistResult);

      if (appResult.error) throw appResult.error;
      const appData = appResult.data;
      setApplication(appData);

      if (schemaResult.data?.fields && Array.isArray(schemaResult.data.fields)) {
        setFormSchema(schemaResult.data.fields as FormField[]);
      }

      if (appData) {
        const batchRelation = Array.isArray(appData.registration_batches)
          ? appData.registration_batches[0]
          : appData.registration_batches;
        if (batchRelation?.name) {
          setBatchName(batchRelation.name);
        }

        const [interviewRes, paymentRes, attemptsRes] = await Promise.all([
          supabase
            .from('interview_requests')
            .select('*')
            .eq('applicant_id', appData.id)
            .in('status', ['pending_review', 'revision_requested', 'approved'])
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
          supabase
            .from('payment_records')
            .select('*')
            .eq('applicant_id', appData.id)
            .order('payment_type', { ascending: true }),
          supabase
            .from('exam_attempts')
            .select('id, exam_id, attempt_number, submitted_at')
            .eq('applicant_id', appData.id)
            .eq('status', 'completed'),
        ]);

        if (interviewRes.data) {
          setInterviewRequest(interviewRes.data as InterviewRequest);
        }

        if (paymentRes.data) {
          setPaymentRecords(paymentRes.data as PaymentRecord[]);
        }

        const attemptsData = attemptsRes.data || [];
        if (attemptsData.length > 0) {
          const attemptIds = attemptsData.map((a) => a.id);
          const examIds = Array.from(new Set(attemptsData.map((a) => a.exam_id)));

          const [examsRes, resultsRes] = await Promise.all([
            supabase
              .from('exams')
              .select('id, title, passing_score')
              .in('id', examIds),
            supabase
              .from('exam_results')
              .select('*')
              .in('attempt_id', attemptIds)
              .order('created_at', { ascending: false }),
          ]);

          if (resultsRes.data) {
            const enrichedResults = resultsRes.data.map((result: any) => {
              const attempt = attemptsData.find((a) => a.id === result.attempt_id);
              const exam = attempt
                ? examsRes.data?.find((e) => e.id === attempt.exam_id)
                : undefined;
              return {
                ...result,
                attempt: attempt
                  ? {
                      ...attempt,
                      exam: exam || { title: 'Unknown Exam', passing_score: 0 },
                    }
                  : {
                      exam_id: '',
                      attempt_number: 1,
                      submitted_at: result.created_at,
                      exam: { title: 'Unknown Exam', passing_score: 0 },
                    },
              };
            });
            setExamResults(enrichedResults);
          }
        } else {
          setExamResults([]);
        }
      }
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  const calculateCompleteness = (): number => {
    if (!application || !application.dynamic_data) return 0;

    const data = application.dynamic_data;
    const activeFields = formSchema.filter((f) => f.type !== 'separator');
    if (activeFields.length === 0) return 0;

    const filledCount = activeFields.filter((f) => {
      const value = data[f.name];
      return value !== null && value !== undefined && String(value).trim() !== '';
    }).length;

    return Math.min(100, Math.round((filledCount / activeFields.length) * 100));
  };

  const getStatusInfo = () => {
    if (!application) {
      return {
        label: 'Belum Mendaftar',
        color: 'bg-slate-100 text-slate-700',
        icon: Clock
      };
    }

    switch (application.status) {
      case 'submitted':
        return {
          label: 'Menunggu Verifikasi',
          color: 'bg-blue-100 text-blue-700',
          icon: Clock
        };
      case 'review':
        return {
          label: 'Dalam Review',
          color: 'bg-amber-100 text-amber-700',
          icon: AlertCircle
        };
      case 'approved':
        return {
          label: 'Diterima',
          color: 'bg-emerald-100 text-emerald-700',
          icon: CheckCircle
        };
      case 'rejected':
        return {
          label: 'Ditolak',
          color: 'bg-red-100 text-red-700',
          icon: AlertCircle
        };
      default:
        return {
          label: 'Draft',
          color: 'bg-slate-100 text-slate-700',
          icon: FileEdit
        };
    }
  };

  const getAdministrationFeeStatus = (): boolean => {
    const adminFeeRecord = paymentRecords.find(r => r.payment_type === 'administration_fee');
    return adminFeeRecord ? (adminFeeRecord.payment_status === 'paid' || adminFeeRecord.payment_status === 'waived') : false;
  };

  const getExamStatus = () => {
    if (examResults.length === 0) {
      return {
        status: 'not_attempted' as const,
        label: 'Belum mengikuti ujian',
        color: 'bg-slate-300',
        icon: Clock,
        examTitle: null,
        percentage: null,
        attemptNumber: null,
        submittedAt: null
      };
    }

    const latestResult = examResults[0];
    const isGraded = latestResult.grading_status === 'completed' && latestResult.passed !== null;

    if (!isGraded) {
      return {
        status: 'pending_grading' as const,
        label: 'Menunggu penilaian',
        color: 'bg-amber-600',
        icon: Clock,
        examTitle: latestResult.attempt?.exam?.title || 'Ujian',
        percentage: null,
        attemptNumber: latestResult.attempt?.attempt_number ?? 1,
        submittedAt: latestResult.attempt?.submitted_at ?? null
      };
    }

    if (latestResult.passed) {
      return {
        status: 'passed' as const,
        label: 'Lulus',
        color: 'bg-emerald-600',
        icon: CheckCircle,
        examTitle: latestResult.attempt?.exam?.title || 'Ujian',
        percentage: latestResult.percentage,
        attemptNumber: latestResult.attempt?.attempt_number ?? 1,
        submittedAt: latestResult.attempt?.submitted_at ?? null
      };
    }

    return {
      status: 'failed' as const,
      label: 'Tidak lulus',
      color: 'bg-red-600',
      icon: XCircle,
      examTitle: latestResult.attempt?.exam?.title || 'Ujian',
      percentage: latestResult.percentage,
      attemptNumber: latestResult.attempt?.attempt_number ?? 1,
      submittedAt: latestResult.attempt?.submitted_at ?? null
    };
  };

  const isAllStepsCompleted = (): boolean => {
    if (!application) return false;

    const formSubmitted = application.status !== 'draft';
    const adminApproved = application.status === 'approved';
    const examPassed = examResults.some(r => r.grading_status === 'completed' && r.passed === true);
    const adminFeePaid = getAdministrationFeeStatus();
    const hasGeneratedDocuments = totalGenerated > 0;

    return formSubmitted && adminApproved && examPassed && adminFeePaid && hasGeneratedDocuments;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-96">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-slate-600">Memuat data...</p>
        </div>
      </div>
    );
  }

  const statusInfo = getStatusInfo();
  const completeness = calculateCompleteness();
  const StatusIcon = statusInfo.icon;

  if (isEditorial) {
    const examStatus = getExamStatus();
    const isSubmitted = Boolean(application && application.status !== 'draft');
    const isVerifiedOrBeyond =
      application?.status === 'review' || application?.status === 'approved';
    const isInterviewDone =
      interviewRequest?.status === 'approved' || interviewRequest?.status === 'completed';
    const isAccepted = application?.status === 'approved';

    const timelineSteps = [
      { code: '01', label: 'Draft', done: Boolean(application), current: !application || application.status === 'draft' },
      { code: '02', label: 'Terkirim', done: isSubmitted, current: application?.status === 'submitted' },
      { code: '03', label: 'Verifikasi', done: isVerifiedOrBeyond, current: application?.status === 'review' },
      { code: '04', label: 'Interview', done: isInterviewDone || isAccepted, current: isVerifiedOrBeyond && !isInterviewDone && !isAccepted },
      { code: '05', label: 'Diterima', done: isAccepted, current: isAccepted },
    ];

    const getNextAction = () => {
      if (!application || application.status === 'draft') {
        return {
          current: 'Pengisian Formulir Pendaftaran',
          next: 'Lengkapi seluruh data siswa dan kirim formulir untuk diverifikasi panitia.',
          ctaLabel: application ? 'Lanjutkan Formulir' : 'Mulai Pendaftaran',
          ctaTo: '/student/application',
        };
      }
      if (application.status === 'submitted' || application.status === 'review') {
        return {
          current: application.status === 'review' ? 'Berkas Sedang Ditinjau' : 'Menunggu Verifikasi Panitia',
          next: interviewRequest
            ? 'Pantau jadwal interview dan cek kesiapan ujian masuk.'
            : 'Ajukan jadwal interview agar proses seleksi dapat berlanjut.',
          ctaLabel: interviewRequest ? 'Lihat Jadwal Interview' : 'Ajukan Interview',
          ctaTo: '/student/interview',
        };
      }
      if (application.status === 'rejected') {
        return {
          current: 'Pendaftaran Memerlukan Perhatian / Ditolak',
          next: 'Baca catatan panitia di bawah atau hubungi sekretariat sekolah.',
          ctaLabel: 'Lihat Formulir',
          ctaTo: '/student/application',
        };
      }
      return {
        current: 'Pendaftaran Diterima',
        next: isAllStepsCompleted()
          ? 'Seluruh tahapan selesai. Unduh dokumen resmi bila diperlukan.'
          : 'Pastikan administrasi dan dokumen kelengkapan telah diselesaikan.',
        ctaLabel: 'Generate Dokumen',
        ctaTo: '/student/generate',
      };
    };

    const actionGuide = getNextAction();
    const formatIdr = (amount: number) => `Rp ${Number(amount || 0).toLocaleString('id-ID')}`;
    const requiredDocs = docChecklist.filter((d) => d.requirement.is_required);
    const uploadedRequiredDocs = requiredDocs.filter((d) => d.submission !== null).length;
    const revisionDocs = docChecklist.filter(
      (d) => d.submission?.status === 'revision_requested',
    );

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-4 border-b border-[#E5E5E5]">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#111111]">Ringkasan Pendaftaran</h1>
            {isHeritage && (
              <div className="h-[1.5px] w-12 mt-1.5" style={{ backgroundColor: '#B08D57' }} />
            )}
            <p className="text-sm text-[#666666] mt-1.5">
              Pantau progres, kelengkapan berkas, dan jadwal seleksi Anda.
            </p>
          </div>
          {application?.registration_number && (
            <div className="text-left sm:text-right">
              <span className="block text-[11px] uppercase tracking-wider text-[#666666]">
                Nomor Pendaftaran
              </span>
              <span className="text-sm font-semibold text-[#111111] tabular-nums">
                {application.registration_number}
              </span>
            </div>
          )}
        </div>

        {/* Flat Bento Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          {/* Hero Status & Linear Timeline Card */}
          <div className="md:col-span-2 bg-white border border-[#E5E5E5] rounded-lg p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <StatusBadge status={application?.status || 'draft'} />
                  {batchName && (
                    <span className="px-2.5 py-0.5 rounded-full border border-[#E5E5E5] bg-[#FAFAFA] text-xs font-medium text-[#666666]">
                      {batchName}
                    </span>
                  )}
                </div>
                <h2 className="text-lg font-semibold text-[#111111] pt-1">{actionGuide.current}</h2>
                <p className="text-sm text-[#666666]">{actionGuide.next}</p>
              </div>

              <Link
                to={actionGuide.ctaTo}
                className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg text-sm font-semibold transition-opacity hover:opacity-90 flex-shrink-0"
                style={{
                  backgroundColor: 'var(--theme-accent)',
                  color: 'var(--theme-accent-fg)',
                }}
              >
                {actionGuide.ctaLabel}
              </Link>
            </div>

            {/* Linear Timeline */}
            <div className="pt-4 border-t border-[#E5E5E5]">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {timelineSteps.map((step) => (
                  <div
                    key={step.code}
                    className={`p-3 rounded-md border ${
                      step.current
                        ? 'bg-[#FAFAFA] border-[#111111]'
                        : step.done
                          ? 'bg-white border-[#E5E5E5]'
                          : 'bg-white border-[#E5E5E5] opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[11px] font-semibold text-[#666666] tabular-nums">
                        {step.code}
                      </span>
                      <span
                        className={`h-2 w-2 rounded-full ${
                          step.done
                            ? 'bg-emerald-600'
                            : step.current
                              ? 'bg-amber-500'
                              : 'bg-neutral-300'
                        }`}
                      />
                    </div>
                    <p className="text-xs font-semibold text-[#111111]">{step.label}</p>
                  </div>
                ))}
              </div>
            </div>

            {application?.admin_comments && (
              <div className="p-4 rounded-lg bg-[#FAFAFA] border border-[#E5E5E5] space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#111111]">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  Catatan Panitia
                </div>
                <p className="text-sm text-[#666666] whitespace-pre-wrap">{application.admin_comments}</p>
              </div>
            )}

            {revisionDocs.length > 0 && (
              <div className="p-4 rounded-lg bg-red-50/60 border border-red-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-red-900">
                    <span className="h-2 w-2 rounded-full bg-red-600" />
                    Berkas Perlu Diunggah Ulang ({revisionDocs.length})
                  </div>
                  <Link
                    to="/student/documents"
                    className="text-xs font-semibold text-red-700 hover:underline"
                  >
                    Perbaiki Berkas →
                  </Link>
                </div>
                <ul className="text-xs text-red-800 space-y-1">
                  {revisionDocs.map((d) => (
                    <li key={d.requirement.id}>
                      <strong>{d.requirement.name}</strong>
                      {d.submission?.admin_notes ? `: ${d.submission.admin_notes}` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Card 2: Document & Form Checklist */}
          <div className="bg-white border border-[#E5E5E5] rounded-lg p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#111111]">Kelengkapan Formulir & Berkas</h3>
                <span className="text-sm font-semibold text-[#111111] tabular-nums">
                  {completeness}%
                </span>
              </div>
              <div className="h-[2px] w-full bg-[#E5E5E5] overflow-hidden">
                <div
                  className="h-full transition-all"
                  style={{ width: `${completeness}%`, backgroundColor: 'var(--theme-accent)' }}
                />
              </div>

              <ul className="space-y-2.5 text-sm pt-1">
                <li className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-[#666666]">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        completeness === 100 ? 'bg-emerald-600' : 'bg-amber-500'
                      }`}
                    />
                    Data Formulir Pendaftaran
                  </span>
                  <span className="text-xs font-medium text-[#111111] tabular-nums">
                    {completeness === 100 ? 'Lengkap' : `${completeness}%`}
                  </span>
                </li>
                <li className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-[#666666]">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        revisionDocs.length > 0
                          ? 'bg-red-600'
                          : requiredDocs.length > 0 && uploadedRequiredDocs >= requiredDocs.length
                            ? 'bg-emerald-600'
                            : 'bg-amber-500'
                      }`}
                    />
                    Berkas Persyaratan Wajib
                  </span>
                  <span className="text-xs font-medium text-[#111111] tabular-nums">
                    {uploadedRequiredDocs}/{requiredDocs.length} terunggah
                  </span>
                </li>
                <li className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-[#666666]">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        totalGenerated > 0 ? 'bg-emerald-600' : 'bg-neutral-300'
                      }`}
                    />
                    Dokumen Surat Tercetak
                  </span>
                  <span className="text-xs font-medium text-[#111111] tabular-nums">
                    {totalGenerated} dibuat ({totalDownloaded} diunduh)
                  </span>
                </li>
              </ul>
            </div>

            <div className="flex items-center gap-2 pt-4 border-t border-[#E5E5E5]">
              <Link
                to="/student/application"
                className="flex-1 text-center px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs font-semibold text-[#111111] hover:bg-[#FAFAFA]"
              >
                Formulir
              </Link>
              <Link
                to="/student/documents"
                className="flex-1 text-center px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs font-semibold text-[#111111] hover:bg-[#FAFAFA]"
              >
                Upload Berkas
              </Link>
              <Link
                to="/student/generate"
                className="flex-1 text-center px-3 py-2 rounded-lg border border-[#E5E5E5] text-xs font-semibold text-[#111111] hover:bg-[#FAFAFA]"
              >
                Surat
              </Link>
            </div>
          </div>

          {/* Card 3: Interview Schedule */}
          <div className="bg-white border border-[#E5E5E5] rounded-lg p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-[#111111]">Jadwal Interview</h3>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#111111]">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      interviewRequest?.status === 'approved' ||
                      interviewRequest?.status === 'completed'
                        ? 'bg-emerald-600'
                        : interviewRequest?.status === 'rejected'
                          ? 'bg-red-600'
                          : interviewRequest
                            ? 'bg-amber-500'
                            : 'bg-neutral-300'
                    }`}
                  />
                  {interviewRequest ? interviewRequest.status.replace('_', ' ') : 'Belum dijadwalkan'}
                </span>
              </div>

              {interviewRequest ? (
                <div className="p-3.5 rounded-md bg-[#FAFAFA] border border-[#E5E5E5] space-y-1.5 text-sm">
                  <p className="font-medium text-[#111111] tabular-nums">
                    {formatSafeDate(interviewRequest.proposed_date, 'EEEE, dd MMM yyyy')} ·{' '}
                    {formatSafeTimeRange(
                      interviewRequest.proposed_time_start,
                      interviewRequest.proposed_time_end,
                    )}
                  </p>
                  <p className="text-xs text-[#666666] capitalize">
                    Metode: {interviewRequest.proposed_type}
                  </p>
                  {interviewRequest.meeting_link && (
                    <a
                      href={interviewRequest.meeting_link}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-block text-xs font-medium underline pt-1"
                      style={{ color: 'var(--theme-accent)' }}
                    >
                      Buka Tautan Meeting
                    </a>
                  )}
                  {(interviewRequest.revision_requested_notes ||
                    interviewRequest.rejection_reason ||
                    interviewRequest.admin_notes) && (
                    <p className="text-xs text-[#666666] pt-1">
                      {interviewRequest.revision_requested_notes ||
                        interviewRequest.rejection_reason ||
                        interviewRequest.admin_notes}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-sm text-[#666666]">
                  Belum ada pengajuan jadwal interview. Ajukan jadwal setelah formulir dikirim.
                </p>
              )}
            </div>

            <div className="pt-4 border-t border-[#E5E5E5]">
              <Link
                to="/student/interview"
                className="block text-center px-3.5 py-2 rounded-lg border border-[#E5E5E5] text-xs font-semibold text-[#111111] hover:bg-[#FAFAFA]"
              >
                Kelola Jadwal Interview
              </Link>
            </div>
          </div>

          {/* Card 4: Exam & Payment Summary */}
          <div className="md:col-span-2 bg-white border border-[#E5E5E5] rounded-lg p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-[#111111]">Ujian Masuk</h3>
                  <Link
                    to="/student/exams"
                    className="text-xs font-semibold hover:underline"
                    style={{ color: 'var(--theme-accent)' }}
                  >
                    Buka Portal Ujian →
                  </Link>
                </div>
                <div className="p-3.5 rounded-md bg-[#FAFAFA] border border-[#E5E5E5] flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-[#111111]">
                      {examStatus.examTitle || 'Ujian Seleksi'}
                    </p>
                    <p className="text-xs text-[#666666] mt-0.5 flex items-center gap-1.5">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          examStatus.status === 'passed'
                            ? 'bg-emerald-600'
                            : examStatus.status === 'failed'
                              ? 'bg-red-600'
                              : examStatus.status === 'pending_grading'
                                ? 'bg-amber-500'
                                : 'bg-neutral-300'
                        }`}
                      />
                      {examStatus.label}
                    </p>
                  </div>
                  {examStatus.percentage !== null && (
                    <span className="text-base font-bold text-[#111111] tabular-nums">
                      {Math.round(examStatus.percentage)}%
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-base font-semibold text-[#111111]">Pembayaran & Administrasi</h3>
                {paymentRecords.length === 0 ? (
                  <div className="p-3.5 rounded-md bg-[#FAFAFA] border border-[#E5E5E5] text-xs text-[#666666]">
                    Belum ada catatan tagihan administrasi.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {paymentRecords.map((rec) => {
                      const isPaid =
                        rec.payment_status === 'paid' || rec.payment_status === 'waived';
                      return (
                        <div
                          key={rec.id}
                          className="p-3.5 rounded-md bg-[#FAFAFA] border border-[#E5E5E5] flex items-center justify-between gap-3"
                        >
                          <div>
                            <p className="text-sm font-medium text-[#111111]">
                              {rec.payment_type === 'entrance_fee'
                                ? 'Biaya Pendaftaran'
                                : 'Biaya Administrasi'}
                            </p>
                            <p className="text-xs text-[#666666] flex items-center gap-1.5 mt-0.5">
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isPaid ? 'bg-emerald-600' : 'bg-amber-500'
                                }`}
                              />
                              {isPaid ? 'Lunas' : rec.payment_status}
                            </p>
                          </div>
                          <div className="text-right tabular-nums">
                            <p className="text-sm font-semibold text-[#111111]">
                              {formatIdr(rec.paid_amount)}
                            </p>
                            <p className="text-[11px] text-[#666666]">
                              dari {formatIdr(rec.total_amount)}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">Dashboard Siswa</h2>
        <p className="text-slate-600 mt-1">Selamat datang di portal pendaftaran SPMB</p>
      </div>

      {docChecklist.some((d) => d.submission?.status === 'revision_requested') && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-6">
          <div className="flex items-start gap-4">
            <div className="h-10 w-10 bg-red-600 rounded-lg flex items-center justify-center flex-shrink-0">
              <AlertCircle className="h-6 w-6 text-white" />
            </div>
            <div className="flex-1">
              <h3 className="font-semibold text-red-900 mb-1">Berkas Persyaratan Perlu Upload Ulang</h3>
              <ul className="text-sm text-red-800 space-y-1 mb-3">
                {docChecklist
                  .filter((d) => d.submission?.status === 'revision_requested')
                  .map((d) => (
                    <li key={d.requirement.id}>
                      <strong>{d.requirement.name}</strong>
                      {d.submission?.admin_notes ? `: ${d.submission.admin_notes}` : ''}
                    </li>
                  ))}
              </ul>
              <Link
                to="/student/documents"
                className="inline-flex items-center gap-2 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 transition-colors text-sm font-medium"
              >
                Upload Ulang Berkas
              </Link>
            </div>
          </div>
        </div>
      )}

      {(!application || application.status === 'draft') && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-6">
          <div className="flex items-start gap-4">
            <div className="h-10 w-10 bg-blue-600 rounded-lg flex items-center justify-center flex-shrink-0">
              <AlertCircle className="h-6 w-6 text-white" />
            </div>
            <div>
              <h3 className="font-semibold text-blue-900 mb-1">
                {!application ? 'Lengkapi Data Pendaftaran' : 'Draft Belum Disubmit'}
              </h3>
              <p className="text-blue-700 text-sm mb-4">
                {!application
                  ? 'Silakan lengkapi formulir pendaftaran untuk melanjutkan proses SPMB.'
                  : 'Anda memiliki draft yang belum disubmit. Lengkapi dan submit formulir untuk diproses admin.'}
              </p>
              <Link
                to="/student/application"
                className="inline-flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
              >
                <FileEdit className="h-4 w-4" />
                {!application ? 'Isi Formulir' : 'Lanjutkan Isi Formulir'}
              </Link>
            </div>
          </div>
        </div>
      )}

      {application && isAllStepsCompleted() && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-6">
          <div className="flex items-start gap-4">
            <div className="h-10 w-10 bg-emerald-600 rounded-lg flex items-center justify-center flex-shrink-0">
              <CheckCircle className="h-6 w-6 text-white" />
            </div>
            <div>
              <h3 className="font-semibold text-emerald-900 mb-1">Selamat! Anda Diterima</h3>
              <p className="text-emerald-700 text-sm mb-4">
                Semua tahapan pendaftaran telah diselesaikan. Anda resmi diterima sebagai siswa baru. Silakan cek email untuk informasi lebih lanjut.
              </p>
            </div>
          </div>
        </div>
      )}

      {application && application.status === 'rejected' && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-6">
          <div className="flex items-start gap-4">
            <div className="h-10 w-10 bg-red-600 rounded-lg flex items-center justify-center flex-shrink-0">
              <AlertCircle className="h-6 w-6 text-white" />
            </div>
            <div>
              <h3 className="font-semibold text-red-900 mb-1">Pendaftaran Ditolak</h3>
              <p className="text-red-700 text-sm">
                Mohon maaf, pendaftaran Anda tidak dapat diproses. Silakan hubungi admin untuk informasi lebih lanjut.
              </p>
            </div>
          </div>
        </div>
      )}

      {application && application.admin_comments && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-6">
          <div className="flex items-start gap-4">
            <div className="h-10 w-10 bg-amber-600 rounded-lg flex items-center justify-center flex-shrink-0">
              <MessageSquare className="h-6 w-6 text-white" />
            </div>
            <div className="flex-1">
              <h3 className="font-semibold text-amber-900 mb-2">Catatan dari Admin</h3>
              <p className="text-amber-800 text-sm whitespace-pre-wrap leading-relaxed">
                {application.admin_comments}
              </p>
              {application.commented_at && (
                <p className="text-xs text-amber-700 mt-3">
                  Diperbarui: {new Date(application.commented_at).toLocaleDateString('id-ID', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {interviewRequest && (
        <div className={`rounded-xl border p-6 ${interviewRequest.status === 'approved' ? 'bg-emerald-50 border-emerald-200' :
          interviewRequest.status === 'revision_requested' ? 'bg-blue-50 border-blue-200' :
            'bg-amber-50 border-amber-200'
          }`}>
          <div className="flex items-start justify-between mb-4">
            <div className="flex items-start gap-4">
              <div className={`h-10 w-10 rounded-lg flex items-center justify-center flex-shrink-0 ${interviewRequest.status === 'approved' ? 'bg-emerald-600' :
                interviewRequest.status === 'revision_requested' ? 'bg-blue-600' :
                  'bg-amber-600'
                }`}>
                <Calendar className="h-6 w-6 text-white" />
              </div>
              <div className="flex-1">
                <h3 className={`font-semibold mb-2 ${interviewRequest.status === 'approved' ? 'text-emerald-900' :
                  interviewRequest.status === 'revision_requested' ? 'text-blue-900' :
                    'text-amber-900'
                  }`}>
                  {interviewRequest.status === 'approved' && 'Jadwal Interview Disetujui'}
                  {interviewRequest.status === 'revision_requested' && 'Permintaan Interview Perlu Revisi'}
                  {interviewRequest.status === 'pending_review' && 'Menunggu Review Interview'}
                </h3>

                <div className="space-y-2 mb-3">
                  <div className="flex items-center gap-2 text-sm">
                    <Calendar className="h-4 w-4" />
                    <span className="font-medium">{formatSafeDate(interviewRequest.proposed_date, 'EEEE, dd MMMM yyyy')}</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <Clock className="h-4 w-4" />
                    <span>{formatSafeTimeRange(interviewRequest.proposed_time_start, interviewRequest.proposed_time_end)}</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    {interviewRequest.proposed_type === 'online' ? (
                      <><Video className="h-4 w-4" /><span>Online</span></>
                    ) : (
                      <><MapPin className="h-4 w-4" /><span>Offline di Sekolah</span></>
                    )}
                  </div>
                </div>

                {interviewRequest.status === 'approved' && interviewRequest.meeting_link && (
                  <div className="bg-white rounded-lg p-3 mb-3">
                    <p className="text-xs font-medium text-emerald-800 mb-1">Link Meeting:</p>
                    <a
                      href={interviewRequest.meeting_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm text-blue-600 hover:text-blue-700 underline break-all"
                    >
                      {interviewRequest.meeting_link}
                    </a>
                  </div>
                )}

                {interviewRequest.admin_notes && (
                  <div className="bg-white rounded-lg p-3 mb-3">
                    <p className="text-xs font-medium mb-1">Catatan Admin:</p>
                    <p className="text-sm">{interviewRequest.admin_notes}</p>
                  </div>
                )}

                {interviewRequest.status === 'revision_requested' && interviewRequest.revision_requested_notes && (
                  <div className="bg-white rounded-lg p-3 mb-3">
                    <p className="text-xs font-medium text-blue-800 mb-1">Perlu Revisi:</p>
                    <p className="text-sm text-blue-700">{interviewRequest.revision_requested_notes}</p>
                  </div>
                )}

                <Link
                  to="/student/interview"
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg transition-colors text-sm font-medium ${interviewRequest.status === 'revision_requested'
                    ? 'bg-blue-600 text-white hover:bg-blue-700'
                    : 'bg-white hover:bg-slate-50'
                    }`}
                >
                  {interviewRequest.status === 'revision_requested' ? (
                    <><Edit2 className="h-4 w-4" />Edit Permintaan</>
                  ) : (
                    <>Lihat Detail</>
                  )}
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className={`h-10 w-10 rounded-lg flex items-center justify-center ${statusInfo.color}`}>
              <StatusIcon className="h-5 w-5" />
            </div>
            <h3 className="font-semibold text-slate-800">Status Pendaftaran</h3>
          </div>
          {application ? (
            <StatusBadge status={application.status} size="md" />
          ) : (
            <p className="text-lg font-semibold text-slate-600">Belum Mendaftar</p>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-10 w-10 bg-slate-50 rounded-lg flex items-center justify-center">
              <FileEdit className="h-5 w-5 text-slate-600" />
            </div>
            <h3 className="font-semibold text-slate-800">Kelengkapan Data</h3>
          </div>
          <div className="flex items-baseline gap-2">
            <p className="text-2xl font-bold text-slate-800">{completeness}%</p>
            <p className="text-sm text-slate-600">lengkap</p>
          </div>
          <div className="mt-3 bg-slate-100 rounded-full h-2 overflow-hidden">
            <div
              className="bg-blue-600 h-full transition-all duration-500"
              style={{ width: `${completeness}%` }}
            />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-10 w-10 bg-slate-50 rounded-lg flex items-center justify-center">
              <Clock className="h-5 w-5 text-slate-600" />
            </div>
            <h3 className="font-semibold text-slate-800">Tanggal Daftar</h3>
          </div>
          {application ? (
            <>
              <p className="text-lg font-semibold text-slate-800">
                {new Date(application.created_at).toLocaleDateString('id-ID', {
                  day: '2-digit',
                  month: 'long',
                  year: 'numeric'
                })}
              </p>
              <p className="text-sm text-slate-600 mt-1">
                {new Date(application.created_at).toLocaleTimeString('id-ID', {
                  hour: '2-digit',
                  minute: '2-digit'
                })}
              </p>
            </>
          ) : (
            <p className="text-slate-600">Belum mendaftar</p>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <h3 className="text-lg font-semibold text-slate-800 mb-4">Langkah-Langkah Pendaftaran</h3>
        <div className="space-y-4">
          <div className="flex items-start gap-4">
            <div className={`h-8 w-8 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0 ${application ? 'bg-emerald-600 text-white' : 'bg-blue-600 text-white'
              }`}>
              {application ? '✓' : '1'}
            </div>
            <div>
              <h4 className="font-medium text-slate-800">Lengkapi Formulir Pendaftaran</h4>
              <p className="text-sm text-slate-600 mt-1">Isi data diri dan informasi pendaftaran dengan lengkap dan benar.</p>
              {application && application.status === 'draft' && (
                <Link
                  to="/student/application"
                  className="text-sm text-blue-600 hover:text-blue-700 font-medium mt-2 inline-block"
                >
                  Lanjutkan mengisi →
                </Link>
              )}
            </div>
          </div>

          <div className="flex items-start gap-4">
            <div className={`h-8 w-8 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0 ${application && application.status !== 'draft' ? 'bg-emerald-600 text-white' : 'bg-slate-300 text-white'
              }`}>
              {application && application.status !== 'draft' ? '✓' : '2'}
            </div>
            <div>
              <h4 className="font-medium text-slate-800">Submit Pendaftaran</h4>
              <p className="text-sm text-slate-600 mt-1">Submit formulir untuk diverifikasi oleh admin.</p>
            </div>
          </div>

          <div className="flex items-start gap-4">
            <div className={`h-8 w-8 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0 ${application && ['approved', 'rejected'].includes(application.status) ? 'bg-emerald-600 text-white' : 'bg-slate-300 text-white'
              }`}>
              {application && ['approved', 'rejected'].includes(application.status) ? '✓' : '3'}
            </div>
            <div>
              <h4 className="font-medium text-slate-800">Tunggu Hasil Verifikasi</h4>
              <p className="text-sm text-slate-600 mt-1">Admin akan memverifikasi data Anda dan memberikan keputusan.</p>
            </div>
          </div>

          {(() => {
            const isInterviewCompleted =
              application?.interview_status === 'completed' ||
              interviewRequest?.status === 'completed';

            return (
              <div className="flex items-start gap-4">
                <div className={`h-8 w-8 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0 ${isInterviewCompleted ? 'bg-emerald-600 text-white' :
                  interviewRequest && interviewRequest.status === 'approved' ? 'bg-blue-600 text-white' :
                    interviewRequest ? 'bg-amber-600 text-white' : 'bg-slate-300 text-white'
                  }`}>
                  {isInterviewCompleted ? '✓' : '4'}
                </div>
                <div className="flex-1">
                  <h4 className="font-medium text-slate-800">Jadwalkan dan Ikuti Interview</h4>
                  {isInterviewCompleted ? (
                    <>
                      <p className="text-sm text-slate-600 mt-1">
                        Interview telah selesai dilaksanakan.
                      </p>
                      {interviewRequest?.proposed_date && (
                        <div className="mt-2 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                          <div className="text-xs text-emerald-800">
                            <div className="font-semibold mb-1">Interview Selesai</div>
                            <div>Tanggal: {formatSafeDate(interviewRequest.proposed_date, 'dd MMM yyyy')}</div>
                          </div>
                        </div>
                      )}
                    </>
                  ) : !interviewRequest ? (
                    <>
                      <p className="text-sm text-slate-600 mt-1">
                        Ajukan permintaan jadwal interview dengan admin.
                      </p>
                      <Link
                        to="/student/interview"
                        className="inline-flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-700 font-medium mt-2"
                      >
                        <Calendar className="h-4 w-4" />
                        Ajukan Interview →
                      </Link>
                    </>
                  ) : interviewRequest.status === 'pending_review' ? (
                    <>
                      <p className="text-sm text-slate-600 mt-1">
                        Permintaan interview Anda sedang ditinjau oleh admin.
                      </p>
                      <div className="mt-2 text-xs text-slate-500">
                        <div>Tanggal: {formatSafeDate(interviewRequest.proposed_date, 'dd MMM yyyy')}</div>
                        <div>Waktu: {formatSafeTimeRange(interviewRequest.proposed_time_start, interviewRequest.proposed_time_end)}</div>
                      </div>
                    </>
                  ) : interviewRequest.status === 'revision_requested' ? (
                    <>
                      <p className="text-sm text-slate-600 mt-1">
                        Permintaan interview perlu direvisi.
                      </p>
                      <Link
                        to="/student/interview"
                        className="inline-flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-700 font-medium mt-2"
                      >
                        <Edit2 className="h-4 w-4" />
                        Edit Permintaan →
                      </Link>
                    </>
                  ) : interviewRequest.status === 'approved' ? (
                    <>
                      <p className="text-sm text-slate-600 mt-1">
                        Interview telah dijadwalkan. Jangan lupa hadir sesuai waktu yang ditentukan.
                      </p>
                      <div className="mt-2 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                        <div className="text-xs text-emerald-800">
                          <div className="font-semibold mb-1">Jadwal Interview</div>
                          <div>Tanggal: {formatSafeDate(interviewRequest.proposed_date, 'dd MMM yyyy')}</div>
                          <div>Waktu: {formatSafeTimeRange(interviewRequest.proposed_time_start, interviewRequest.proposed_time_end)}</div>
                          <div>Tipe: {interviewRequest.proposed_type === 'online' ? 'Online' : 'Offline'}</div>
                        </div>
                      </div>
                      <Link
                        to="/student/interview"
                        className="inline-flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-700 font-medium mt-2"
                      >
                        Lihat Detail →
                      </Link>
                    </>
                  ) : null}
                </div>
              </div>
            );
          })()}

          <div className="flex items-start gap-4">
            {(() => {
              const examStatus = getExamStatus();

              return (
                <>
                  <div className={`h-8 w-8 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0 ${examStatus.status === 'passed' ? 'bg-emerald-600 text-white' :
                    examStatus.status === 'pending_grading' ? 'bg-amber-600 text-white' :
                      examStatus.status === 'failed' ? 'bg-red-600 text-white' : 'bg-slate-300 text-white'
                    }`}>
                    {examStatus.status === 'passed' ? '✓' : '5'}
                  </div>
                  <div className="flex-1">
                    <h4 className="font-medium text-slate-800">Ikuti dan Lulus Ujian</h4>

                    {examStatus.status === 'not_attempted' && (
                      <>
                        <p className="text-sm text-slate-600 mt-1">
                          Ikuti ujian untuk melanjutkan proses pendaftaran.
                        </p>
                        <Link
                          to="/student/exams"
                          className="inline-flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-700 font-medium mt-2"
                        >
                          Mulai Ujian →
                        </Link>
                      </>
                    )}

                    {examStatus.status === 'pending_grading' && (
                      <>
                        <p className="text-sm text-slate-600 mt-1">
                          Hasil ujian sedang dinilai oleh admin. Silakan tunggu.
                        </p>
                        <div className="mt-2 text-xs text-slate-500">
                          <div>Ujian: {examStatus.examTitle}</div>
                          <div>Disubmit: {formatSafeDate(examStatus.submittedAt, 'dd MMM yyyy, HH:mm')}</div>
                        </div>
                      </>
                    )}

                    {examStatus.status === 'passed' && (
                      <>
                        <p className="text-sm text-slate-600 mt-1">
                          Selamat! Anda telah lulus ujian.
                        </p>
                        <div className="mt-2 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                          <div className="text-xs text-emerald-800">
                            <div className="font-semibold mb-1">{examStatus.examTitle}</div>
                            <div>Nilai: {examStatus.percentage}%</div>
                            <div>Tanggal: {formatSafeDate(examStatus.submittedAt, 'dd MMM yyyy')}</div>
                          </div>
                        </div>
                      </>
                    )}

                    {examStatus.status === 'failed' && (
                      <>
                        <p className="text-sm text-slate-600 mt-1">
                          Anda belum lulus ujian. Jangan menyerah, Anda dapat mencoba lagi.
                        </p>
                        <div className="mt-2 bg-red-50 border border-red-200 rounded-lg p-3 mb-2">
                          <div className="text-xs text-red-800">
                            <div className="font-semibold mb-1">{examStatus.examTitle}</div>
                            <div>Nilai: {examStatus.percentage}%</div>
                            <div>Percobaan #{examStatus.attemptNumber}</div>
                          </div>
                        </div>
                        <Link
                          to="/student/exams"
                          className="inline-flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-700 font-medium"
                        >
                          Coba Lagi →
                        </Link>
                      </>
                    )}
                  </div>
                </>
              );
            })()}
          </div>

          <div className="flex items-start gap-4">
            <div className={`h-8 w-8 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0 ${getAdministrationFeeStatus()
              ? 'bg-emerald-600 text-white'
              : paymentRecords.some(r => r.payment_type === 'administration_fee')
                ? 'bg-blue-600 text-white'
                : 'bg-slate-300 text-white'
              }`}>
              {getAdministrationFeeStatus() ? '✓' : '6'}
            </div>
            <div className="flex-1">
              <h4 className="font-medium text-slate-800">Pembayaran Biaya Administrasi</h4>
              <p className="text-sm text-slate-600 mt-1">
                {!paymentRecords.some(r => r.payment_type === 'administration_fee')
                  ? 'Menunggu admin untuk setup biaya administrasi Anda.'
                  : getAdministrationFeeStatus()
                    ? 'Biaya administrasi telah lunas.'
                    : 'Biaya administrasi harus dibayar untuk menyelesaikan pendaftaran.'}
              </p>
              {paymentRecords.some(r => r.payment_type === 'administration_fee') && !getAdministrationFeeStatus() && (
                <p className="text-xs text-slate-500 mt-2">
                  💡 Catatan: Biaya masuk dapat dibayar bertahap setelah diterima.
                </p>
              )}
            </div>
          </div>

          <div className="flex items-start gap-4">
            <div className={`h-8 w-8 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0 ${totalGenerated === 0 ? 'bg-slate-300 text-white' :
              totalDownloaded === totalGenerated ? 'bg-emerald-600 text-white' : 'bg-blue-600 text-white'
              }`}>
              {totalGenerated > 0 && totalDownloaded === totalGenerated ? '✓' : '7'}
            </div>
            <div className="flex-1">
              <h4 className="font-medium text-slate-800">Generate Dokumen</h4>
              <p className="text-sm text-slate-600 mt-1">
                {totalGenerated === 0
                  ? 'Generate dan unduh dokumen resmi Anda seperti surat penerimaan, konfirmasi, dan lainnya setelah pendaftaran diproses.'
                  : totalDownloaded === totalGenerated
                    ? `Semua dokumen (${totalGenerated}) sudah diunduh.`
                    : `Unduh dokumen yang sudah di-generate. Progress: ${totalDownloaded} dari ${totalGenerated} dokumen sudah diunduh.`}
              </p>
              {totalGenerated > 0 && (
                <div className="mt-3">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-slate-700">
                      {totalDownloaded}/{totalGenerated} dokumen
                    </span>
                    <span className="text-xs font-medium text-slate-700">
                      {Math.round((totalDownloaded / totalGenerated) * 100)}%
                    </span>
                  </div>
                  <div className="bg-slate-100 rounded-full h-2 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-500 ${totalDownloaded === totalGenerated ? 'bg-emerald-600' : 'bg-blue-600'
                        }`}
                      style={{ width: `${Math.round((totalDownloaded / totalGenerated) * 100)}%` }}
                    />
                  </div>
                  {(totalGenerated === 0 || totalDownloaded < totalGenerated) && (
                    <Link
                      to="/student/generate"
                      className="inline-flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-700 font-medium mt-3"
                    >
                      <Download className="h-4 w-4" />
                      Lihat & Generate Dokumen
                    </Link>
                  )}
                </div>
              )}
              {totalGenerated === 0 && (
                <Link
                  to="/student/generate"
                  className="inline-flex items-center gap-1.5 text-sm text-blue-600 hover:text-blue-700 font-medium mt-2"
                >
                  <Download className="h-4 w-4" />
                  Buka Halaman Dokumen →
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>

      {application && (
        <div className="bg-white rounded-xl border border-slate-200 p-6">
          <h3 className="text-lg font-semibold text-slate-800 mb-4">Riwayat Pendaftaran</h3>
          <div className="space-y-3">
            <div className="flex items-center justify-between py-2 border-b border-slate-100">
              <span className="text-sm text-slate-600">Dibuat</span>
              <span className="text-sm font-medium text-slate-800">
                {new Date(application.created_at).toLocaleDateString('id-ID', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit'
                })}
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-slate-100">
              <span className="text-sm text-slate-600">Terakhir Diupdate</span>
              <span className="text-sm font-medium text-slate-800">
                {new Date(application.updated_at).toLocaleDateString('id-ID', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit'
                })}
              </span>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-sm text-slate-600">ID Pendaftaran</span>
              <span className="text-sm font-mono text-slate-800">
                {application.registration_number || `${application.id.slice(0, 8)}...`}
              </span>
            </div>
          </div>
        </div>
      )}

      {paymentRecords.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-6">
          <div className="flex items-center gap-3 mb-4">
            <DollarSign className="h-6 w-6 text-blue-600" />
            <h3 className="text-lg font-semibold text-slate-800">Informasi Pembayaran</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div className="p-3 bg-emerald-50 border-2 border-emerald-300 rounded-lg">
              <div className="flex items-center gap-2 mb-1">
                <AlertCircle className="h-4 w-4 text-emerald-700" />
                <span className="text-xs font-bold text-emerald-900 uppercase">Biaya Administrasi (WAJIB)</span>
              </div>
              <p className="text-xs text-emerald-800">
                Harus dibayar lunas untuk menyelesaikan pendaftaran dan diterima sebagai siswa baru.
              </p>
            </div>

            <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
              <div className="flex items-center gap-2 mb-1">
                <AlertCircle className="h-4 w-4 text-blue-600" />
                <span className="text-xs font-bold text-blue-900 uppercase">Biaya Masuk (OPSIONAL)</span>
              </div>
              <p className="text-xs text-blue-800">
                Dapat dibayar secara bertahap setelah Anda diterima sebagai siswa baru.
              </p>
            </div>
          </div>

          <PaymentSummaryCard paymentRecords={paymentRecords} batchName={batchName || undefined} />

          <div className="space-y-6 mt-6">
            {paymentRecords.find(r => r.payment_type === 'administration_fee') && (
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <div className="h-6 px-3 bg-emerald-600 text-white text-xs font-bold rounded-full flex items-center justify-center">
                    WAJIB
                  </div>
                  <h4 className="font-semibold text-slate-800">Biaya Administrasi</h4>
                </div>
                <PaymentInfoCard paymentRecord={paymentRecords.find(r => r.payment_type === 'administration_fee')!} />
              </div>
            )}

            {paymentRecords.find(r => r.payment_type === 'entrance_fee') && (
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <div className="h-6 px-3 bg-blue-600 text-white text-xs font-bold rounded-full flex items-center justify-center">
                    DAPAT DICICIL
                  </div>
                  <h4 className="font-semibold text-slate-800">Biaya Masuk</h4>
                </div>
                <PaymentInfoCard paymentRecord={paymentRecords.find(r => r.payment_type === 'entrance_fee')!} />
              </div>
            )}
          </div>

          <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
            <p className="text-sm text-blue-900">
              <strong>Catatan:</strong> Status pembayaran Anda dikelola oleh admin.
              Jika Anda telah melakukan pembayaran, silakan hubungi admin untuk konfirmasi dan update status pembayaran Anda.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
