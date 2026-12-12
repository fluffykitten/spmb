import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  FileText,
  Clock,
  CheckCircle,
  Calendar,
  ClipboardCheck,
  AlertCircle,
  ArrowRight,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAcademicYear } from '../../contexts/AcademicYearContext';
import { FIELD_NAMES, getFieldValue } from '../../lib/fieldConstants';
import { MonitoringStatusBadge } from '../../components/admin/MonitoringStatusBadge';

interface DashboardStats {
  totalApplicants: number;
  pendingVerification: number;
  accepted: number;
  rejected: number;
  totalTemplates: number;
  pendingInterviews: number;
  pendingExamGrading: number;
}

interface ActivityItem {
  id: string;
  type: 'applicant' | 'interview';
  title: string;
  subtitle: string;
  status: string;
  timestamp: string;
  to: string;
}

export const AdminDashboard: React.FC = () => {
  const [stats, setStats] = useState<DashboardStats>({
    totalApplicants: 0,
    pendingVerification: 0,
    accepted: 0,
    rejected: 0,
    totalTemplates: 0,
    pendingInterviews: 0,
    pendingExamGrading: 0,
  });
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { selectedYearId } = useAcademicYear();

  const fetchStats = useCallback(async (options?: { silent?: boolean }) => {
    try {
      if (!options?.silent) {
        setLoading(true);
      }
      setError(null);

      const applicantsBase = () => {
        let q = supabase.from('applicants').select('*', { count: 'exact', head: true });
        if (selectedYearId) q = q.eq('academic_year_id', selectedYearId);
        return q;
      };

      const pendingApplicantsBase = () => {
        let q = supabase
          .from('applicants')
          .select('*', { count: 'exact', head: true })
          .in('status', ['submitted', 'review', 'reviewed']);
        if (selectedYearId) q = q.eq('academic_year_id', selectedYearId);
        return q;
      };

      const approvedApplicantsBase = () => {
        let q = supabase
          .from('applicants')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'approved');
        if (selectedYearId) q = q.eq('academic_year_id', selectedYearId);
        return q;
      };

      const rejectedApplicantsBase = () => {
        let q = supabase
          .from('applicants')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'rejected');
        if (selectedYearId) q = q.eq('academic_year_id', selectedYearId);
        return q;
      };

      const pendingInterviewsBase = () => {
        if (selectedYearId) {
          return supabase
            .from('interview_requests')
            .select('id, applicants!inner(academic_year_id)', { count: 'exact', head: true })
            .eq('status', 'pending_review')
            .eq('applicants.academic_year_id', selectedYearId);
        }
        return supabase
          .from('interview_requests')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'pending_review');
      };

      const pendingGradingBase = () => {
        if (selectedYearId) {
          return supabase
            .from('exam_results')
            .select('id, exam_attempts!inner(applicants!inner(academic_year_id))', {
              count: 'exact',
              head: true,
            })
            .in('grading_status', ['pending', 'partial'])
            .eq('exam_attempts.applicants.academic_year_id', selectedYearId);
        }
        return supabase
          .from('exam_results')
          .select('*', { count: 'exact', head: true })
          .in('grading_status', ['pending', 'partial']);
      };

      const recentApplicantsBase = () => {
        let q = supabase
          .from('applicants')
          .select('id, registration_number, status, dynamic_data, updated_at, created_at')
          .order('updated_at', { ascending: false })
          .limit(5);
        if (selectedYearId) q = q.eq('academic_year_id', selectedYearId);
        return q;
      };

      const recentInterviewsBase = () => {
        if (selectedYearId) {
          return supabase
            .from('interview_requests')
            .select('id, status, proposed_date, created_at, applicants!inner(registration_number, dynamic_data, academic_year_id)')
            .eq('applicants.academic_year_id', selectedYearId)
            .order('created_at', { ascending: false })
            .limit(5);
        }
        return supabase
          .from('interview_requests')
          .select('id, status, proposed_date, created_at, applicants(registration_number, dynamic_data)')
          .order('created_at', { ascending: false })
          .limit(5);
      };

      const [
        totalResult,
        pendingResult,
        acceptedResult,
        rejectedResult,
        templatesResult,
        interviewsResult,
        pendingGradingResult,
        recentApplicantsResult,
        recentInterviewsResult,
      ] = await Promise.all([
        applicantsBase(),
        pendingApplicantsBase(),
        approvedApplicantsBase(),
        rejectedApplicantsBase(),
        supabase.from('letter_templates').select('*', { count: 'exact', head: true }),
        pendingInterviewsBase(),
        pendingGradingBase(),
        recentApplicantsBase(),
        recentInterviewsBase(),
      ]);

      const firstError =
        totalResult.error ||
        pendingResult.error ||
        acceptedResult.error ||
        rejectedResult.error ||
        templatesResult.error ||
        interviewsResult.error ||
        pendingGradingResult.error;

      if (firstError) {
        throw firstError;
      }

      setStats({
        totalApplicants: totalResult.count || 0,
        pendingVerification: pendingResult.count || 0,
        accepted: acceptedResult.count || 0,
        rejected: rejectedResult.count || 0,
        totalTemplates: templatesResult.count || 0,
        pendingInterviews: interviewsResult.count || 0,
        pendingExamGrading: pendingGradingResult.count || 0,
      });

      const appActivities: ActivityItem[] = (recentApplicantsResult.data || []).map((app: any) => {
        const name = getFieldValue(app.dynamic_data, FIELD_NAMES.NAMA_LENGKAP) || 'Calon Siswa';
        return {
          id: `app-${app.id}`,
          type: 'applicant',
          title: name,
          subtitle: app.registration_number
            ? `Pendaftaran (${app.registration_number})`
            : 'Formulir pendaftaran',
          status: app.status,
          timestamp: app.updated_at || app.created_at,
          to: '/admin/students',
        };
      });

      const interviewActivities: ActivityItem[] = (recentInterviewsResult.data || []).map((ir: any) => {
        const applicant = Array.isArray(ir.applicants) ? ir.applicants[0] : ir.applicants;
        const name = getFieldValue(applicant?.dynamic_data, FIELD_NAMES.NAMA_LENGKAP) || 'Calon Siswa';
        return {
          id: `ir-${ir.id}`,
          type: 'interview',
          title: `Interview: ${name}`,
          subtitle: ir.proposed_date
            ? `Jadwal diajukan: ${new Date(ir.proposed_date).toLocaleDateString('id-ID', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              })}`
            : 'Pengajuan jadwal interview',
          status: ir.status,
          timestamp: ir.created_at,
          to: '/admin/interviews',
        };
      });

      const merged = [...appActivities, ...interviewActivities]
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
        .slice(0, 8);

      setActivities(merged);
    } catch (err) {
      console.error('Error fetching dashboard stats:', err);
      setError('Gagal memuat data dashboard. Silakan muat ulang halaman.');
    } finally {
      if (!options?.silent) {
        setLoading(false);
      }
    }
  }, [selectedYearId]);

  useEffect(() => {
    fetchStats();

    const channel = supabase
      .channel(`dashboard-changes-${selectedYearId || 'all'}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'applicants' }, () =>
        fetchStats({ silent: true })
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'letter_templates' }, () =>
        fetchStats({ silent: true })
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'interview_requests' }, () =>
        fetchStats({ silent: true })
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'exam_results' }, () =>
        fetchStats({ silent: true })
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'exam_attempts' }, () =>
        fetchStats({ silent: true })
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchStats, selectedYearId]);

  const cards = [
    {
      label: 'Total Pendaftar',
      value: stats.totalApplicants,
      hint: stats.rejected > 0 ? `${stats.rejected} ditolak` : undefined,
      icon: Users,
      iconBg: 'bg-blue-50',
      iconColor: 'text-blue-600',
      to: '/admin/students',
    },
    {
      label: 'Menunggu Verifikasi',
      value: stats.pendingVerification,
      icon: Clock,
      iconBg: 'bg-amber-50',
      iconColor: 'text-amber-600',
      to: '/admin/students',
    },
    {
      label: 'Diterima',
      value: stats.accepted,
      icon: CheckCircle,
      iconBg: 'bg-emerald-50',
      iconColor: 'text-emerald-600',
      to: '/admin/students',
    },
    {
      label: 'Template Surat',
      value: stats.totalTemplates,
      icon: FileText,
      iconBg: 'bg-slate-50',
      iconColor: 'text-slate-600',
      to: '/admin/templates',
    },
    {
      label: 'Pending Interview',
      value: stats.pendingInterviews,
      icon: Calendar,
      iconBg: 'bg-purple-50',
      iconColor: 'text-purple-600',
      to: '/admin/interviews',
    },
    {
      label: 'Pending Penilaian Exam',
      value: stats.pendingExamGrading,
      icon: ClipboardCheck,
      iconBg: 'bg-orange-50',
      iconColor: 'text-orange-600',
      to: '/admin/exams',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">Dashboard Administrator</h2>
        <p className="text-slate-600 mt-1">Selamat datang di panel administrator SPMB</p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0" />
            <p className="text-sm text-red-800">{error}</p>
          </div>
          <button
            onClick={() => fetchStats()}
            className="text-sm font-medium text-red-700 hover:text-red-900 underline"
          >
            Coba Lagi
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              to={card.to}
              className="bg-white rounded-xl border border-slate-200 p-6 hover:border-blue-300 hover:shadow-sm transition-all group"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-slate-600">{card.label}</p>
                  <p className="text-3xl font-bold text-slate-800 mt-2">
                    {loading ? '...' : card.value}
                  </p>
                  {card.hint && !loading && (
                    <p className="text-xs text-slate-500 mt-1">{card.hint}</p>
                  )}
                </div>
                <div className={`h-12 w-12 ${card.iconBg} rounded-lg flex items-center justify-center`}>
                  <Icon className={`h-6 w-6 ${card.iconColor}`} />
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-slate-800">Aktivitas Terbaru</h3>
          <Link
            to="/admin/students"
            className="text-sm text-blue-600 hover:text-blue-700 font-medium inline-flex items-center gap-1"
          >
            Lihat Semua <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <div className="text-center py-8 text-slate-500 text-sm">Memuat aktivitas...</div>
        ) : activities.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-slate-500">Belum ada aktivitas</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {activities.map((item) => (
              <Link
                key={item.id}
                to={item.to}
                className="flex items-center justify-between py-3 px-2 -mx-2 rounded-lg hover:bg-slate-50 transition-colors gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`h-9 w-9 rounded-lg flex items-center justify-center flex-shrink-0 ${
                      item.type === 'interview'
                        ? 'bg-purple-50 text-purple-600'
                        : 'bg-blue-50 text-blue-600'
                    }`}
                  >
                    {item.type === 'interview' ? (
                      <Calendar className="h-4 w-4" />
                    ) : (
                      <Users className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">{item.title}</p>
                    <p className="text-xs text-slate-500 truncate">{item.subtitle}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3 flex-shrink-0">
                  <MonitoringStatusBadge
                    status={item.status}
                    type={item.type === 'interview' ? 'interview' : 'form'}
                  />
                  <span className="text-xs text-slate-400 hidden sm:inline">
                    {new Date(item.timestamp).toLocaleDateString('id-ID', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
