import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../../lib/supabase';
import { useAcademicYear } from '../../contexts/AcademicYearContext';
import { MonitoringStatusBadge } from './MonitoringStatusBadge';
import { DocumentDownloadStatus } from './DocumentDownloadStatus';
import { PaymentStatusCell } from './PaymentStatusCell';
import { PaymentUpdateModal } from './PaymentUpdateModal';
import { StudentProgressDrawer } from './StudentProgressDrawer';
import {
  RefreshCw,
  Download,
  Search,
  Filter,
  X,
  AlertCircle,
  CheckCircle2,
  LayoutGrid,
  Table as TableIcon,
  FileText,
  MessageSquare,
  GraduationCap,
  Wallet,
  Edit3,
  UserPlus,
  Check,
  XCircle,
  Phone,
  Mail,
  Loader2
} from 'lucide-react';
import * as XLSX from 'xlsx';

export interface MonitoringData {
  profile_id: string;
  user_id: string;
  full_name: string;
  email: string;
  phone_number: string | null;
  applicant_id: string | null;
  registration_number: string | null;
  form_status: string | null;
  admin_comments: string | null;
  application_date: string | null;
  interview_status: string | null;
  interview_score: number | null;
  exam_status: string | null;
  exam_score: number | null;
  auto_exam_score: number | null;
  final_score: number | null;
  documents_downloaded_count: number;
  total_documents_count: number;
  latest_interview_request_status: string | null;
  exam_attempts_count: number;
  entrance_fee_status: string | null;
  entrance_fee_paid: number | null;
  entrance_fee_total: number | null;
  administration_fee_status: string | null;
  administration_fee_paid: number | null;
  administration_fee_total: number | null;
  academic_year_id: string | null;
}

type QuickTab = 'all' | 'needs_action' | 'unpaid' | 'approved';
type ViewMode = 'cards' | 'table';

const formatRupiahShort = (amount: number | null | undefined) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0
  }).format(Number(amount) || 0);

const getInitials = (name: string | null | undefined): string => {
  if (!name) return 'S';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const getProgressCompletedCount = (item: MonitoringData): number => {
  if (!item.applicant_id) return 0;
  let done = 0;
  if (item.form_status === 'approved') done++;
  if (item.interview_status === 'completed') done++;
  if (item.exam_status === 'completed') done++;
  if (
    ['paid', 'waived'].includes(item.entrance_fee_status || '') &&
    ['paid', 'waived'].includes(item.administration_fee_status || '')
  ) {
    done++;
  }
  return done;
};

const needsTeacherAction = (item: MonitoringData): boolean => {
  if (!item.applicant_id) return true;
  if (item.form_status === 'submitted' || item.form_status === 'reviewed') return true;
  if (
    item.interview_status === 'scheduled' ||
    item.latest_interview_request_status === 'pending_review'
  ) {
    return true;
  }
  if (item.exam_status === 'in_progress') return true;
  return false;
};

const hasUnpaidBalance = (item: MonitoringData): boolean => {
  if (!item.applicant_id) return false;
  return (
    item.entrance_fee_status === 'unpaid' ||
    item.entrance_fee_status === 'partial' ||
    item.administration_fee_status === 'unpaid' ||
    item.administration_fee_status === 'partial'
  );
};

export const UserMonitoringTab: React.FC = () => {
  const [data, setData] = useState<MonitoringData[]>([]);
  const [wawancaraMap, setWawancaraMap] = useState<Record<string, { status: string; score: number }>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [quickTab, setQuickTab] = useState<QuickTab>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('cards');
  const [searchTerm, setSearchTerm] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({
    formStatus: 'all',
    interviewStatus: 'all',
    examStatus: 'all',
    paymentStatus: 'all',
    documentStatus: 'all'
  });

  const [drawerUserId, setDrawerUserId] = useState<string | null>(null);
  const [busyRowId, setBusyRowId] = useState<string | null>(null);
  const [paymentModal, setPaymentModal] = useState<{
    applicantId: string;
    applicantName: string;
    paymentType: 'entrance_fee' | 'administration_fee';
  } | null>(null);

  const { selectedYearId, activeYear } = useAcademicYear();

  useEffect(() => {
    fetchMonitoringData();
  }, [selectedYearId, activeYear?.id]);

  useEffect(() => {
    if (!toastMsg) return;
    const timer = setTimeout(() => setToastMsg(null), 4000);
    return () => clearTimeout(timer);
  }, [toastMsg]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
  };

  const fetchMonitoringData = async () => {
    try {
      setLoading(true);
      setError(null);

      const [monitoringRes, wawancaraRes] = await Promise.all([
        supabase
          .from('user_monitoring_status')
          .select('*')
          .order('application_date', { ascending: false, nullsFirst: false }),
        supabase
          .from('wawancara_interviews')
          .select('applicant_id, status, weighted_score, updated_at')
          .order('updated_at', { ascending: false })
      ]);

      if (monitoringRes.error) throw monitoringRes.error;

      let filtered = (monitoringRes.data || []) as MonitoringData[];
      if (selectedYearId) {
        const isViewingActiveYear = !activeYear || selectedYearId === activeYear.id;
        filtered = filtered.filter(
          (item) =>
            item.academic_year_id === selectedYearId ||
            (isViewingActiveYear && item.academic_year_id === null)
        );
      }
      setData(filtered);

      if (wawancaraRes.error) {
        console.warn('[UserMonitoringTab] Could not fetch wawancara data:', wawancaraRes.error);
      } else {
        const map: Record<string, { status: string; score: number }> = {};
        for (const w of wawancaraRes.data || []) {
          if (w.applicant_id && !map[w.applicant_id]) {
            map[w.applicant_id] = { status: w.status, score: Number(w.weighted_score) || 0 };
          }
        }
        setWawancaraMap(map);
      }
    } catch (err) {
      console.error('[UserMonitoringTab] Error fetching monitoring data:', err);
      setError('Gagal memuat data monitoring siswa. Silakan coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  const tabCounts = useMemo(() => {
    return {
      all: data.length,
      needs_action: data.filter(needsTeacherAction).length,
      unpaid: data.filter(hasUnpaidBalance).length,
      approved: data.filter((item) => item.form_status === 'approved').length
    };
  }, [data]);

  const filteredData = useMemo(() => {
    let result = data;

    if (quickTab === 'needs_action') {
      result = result.filter(needsTeacherAction);
    } else if (quickTab === 'unpaid') {
      result = result.filter(hasUnpaidBalance);
    } else if (quickTab === 'approved') {
      result = result.filter((item) => item.form_status === 'approved');
    }

    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase().trim();
      result = result.filter(
        (item) =>
          item.full_name?.toLowerCase().includes(term) ||
          item.email?.toLowerCase().includes(term) ||
          item.registration_number?.toLowerCase().includes(term) ||
          item.phone_number?.toLowerCase().includes(term)
      );
    }

    if (filters.formStatus !== 'all') {
      result = result.filter((item) => item.form_status === filters.formStatus);
    }

    if (filters.interviewStatus !== 'all') {
      result = result.filter(
        (item) =>
          item.interview_status === filters.interviewStatus ||
          item.latest_interview_request_status === filters.interviewStatus
      );
    }

    if (filters.examStatus !== 'all') {
      result = result.filter((item) => item.exam_status === filters.examStatus);
    }

    if (filters.paymentStatus !== 'all') {
      if (filters.paymentStatus === 'unpaid') {
        result = result.filter(
          (item) =>
            item.entrance_fee_status === 'unpaid' || item.administration_fee_status === 'unpaid'
        );
      } else if (filters.paymentStatus === 'partial') {
        result = result.filter(
          (item) =>
            item.entrance_fee_status === 'partial' || item.administration_fee_status === 'partial'
        );
      } else if (filters.paymentStatus === 'paid') {
        result = result.filter(
          (item) =>
            ['paid', 'waived'].includes(item.entrance_fee_status || '') &&
            ['paid', 'waived'].includes(item.administration_fee_status || '')
        );
      }
    }

    if (filters.documentStatus !== 'all') {
      if (filters.documentStatus === 'none') {
        result = result.filter((item) => item.documents_downloaded_count === 0);
      } else if (filters.documentStatus === 'partial') {
        result = result.filter(
          (item) =>
            item.documents_downloaded_count > 0 &&
            item.documents_downloaded_count < item.total_documents_count
        );
      } else if (filters.documentStatus === 'complete') {
        result = result.filter(
          (item) =>
            item.total_documents_count > 0 &&
            item.documents_downloaded_count >= item.total_documents_count
        );
      }
    }

    return result;
  }, [data, quickTab, searchTerm, filters]);

  const activeDrawerStudent = useMemo(
    () => (drawerUserId ? data.find((d) => d.user_id === drawerUserId) || null : null),
    [data, drawerUserId]
  );

  const clearFilters = () => {
    setFilters({
      formStatus: 'all',
      interviewStatus: 'all',
      examStatus: 'all',
      paymentStatus: 'all',
      documentStatus: 'all'
    });
    setQuickTab('all');
    setSearchTerm('');
  };

  const handleQuickFormStatus = async (item: MonitoringData, nextStatus: 'approved' | 'rejected') => {
    if (!item.applicant_id) return;
    const actionLabel = nextStatus === 'approved' ? 'menerima' : 'menolak';
    if (!confirm(`Yakin ingin ${actionLabel} pendaftaran ${item.full_name || 'siswa ini'}?`)) {
      return;
    }

    try {
      setBusyRowId(item.applicant_id);
      const { error: updateError } = await supabase
        .from('applicants')
        .update({ status: nextStatus, updated_at: new Date().toISOString() })
        .eq('id', item.applicant_id);

      if (updateError) throw updateError;
      await fetchMonitoringData();
      showToast(
        `Status formulir ${item.full_name} diubah menjadi ${nextStatus === 'approved' ? 'Diterima' : 'Ditolak'}.`
      );
    } catch (err: any) {
      console.error('[UserMonitoringTab] Quick status error:', err);
      alert('Gagal mengubah status formulir: ' + (err?.message || 'Terjadi kesalahan'));
    } finally {
      setBusyRowId(null);
    }
  };

  const handleQuickInterviewComplete = async (item: MonitoringData) => {
    if (!item.applicant_id) return;
    try {
      setBusyRowId(item.applicant_id);
      const { error: updateError } = await supabase
        .from('applicants')
        .update({ interview_status: 'completed', updated_at: new Date().toISOString() })
        .eq('id', item.applicant_id);

      if (updateError) throw updateError;
      await fetchMonitoringData();
      showToast(`Wawancara ${item.full_name} ditandai Selesai.`);
    } catch (err: any) {
      console.error('[UserMonitoringTab] Quick interview error:', err);
      alert('Gagal mengubah status wawancara: ' + (err?.message || 'Terjadi kesalahan'));
    } finally {
      setBusyRowId(null);
    }
  };

  const handleCreateApplicantRecord = async (item: MonitoringData) => {
    try {
      setBusyRowId(item.user_id);

      const targetYearId = selectedYearId || activeYear?.id || null;
      let batchId: string | null = null;

      if (targetYearId) {
        const { data: batch } = await supabase
          .from('registration_batches')
          .select('id')
          .eq('academic_year_id', targetYearId)
          .eq('is_active', true)
          .order('display_order', { ascending: true })
          .limit(1)
          .maybeSingle();
        batchId = batch?.id || null;
      }

      const { error: insertError } = await supabase.from('applicants').insert({
        user_id: item.user_id,
        academic_year_id: targetYearId,
        registration_batch_id: batchId,
        status: 'draft',
        dynamic_data: {
          nama_lengkap: item.full_name || '',
          email: item.email || '',
          no_telepon: item.phone_number || ''
        }
      });

      if (insertError) throw insertError;

      await fetchMonitoringData();
      showToast(`Data pendaftar untuk ${item.full_name} siap diisi.`);
      setDrawerUserId(item.user_id);
    } catch (err: any) {
      console.error('[UserMonitoringTab] Create applicant error:', err);
      alert('Gagal membuat data pendaftar: ' + (err?.message || 'Terjadi kesalahan'));
    } finally {
      setBusyRowId(null);
    }
  };

  const exportToExcel = () => {
    const exportData = filteredData.map((item, index) => {
      const wawancara = item.applicant_id ? wawancaraMap[item.applicant_id] : undefined;
      return {
        No: index + 1,
        'Nama Lengkap': item.full_name || 'N/A',
        Email: item.email || 'N/A',
        'No. HP': item.phone_number || 'N/A',
        'No. Registrasi': item.registration_number || 'N/A',
        'Status Formulir': item.form_status || 'Belum Ada',
        'Tanggal Daftar': item.application_date
          ? new Date(item.application_date).toLocaleDateString('id-ID')
          : 'N/A',
        'Dokumen Diunduh': `${item.documents_downloaded_count}/${item.total_documents_count}`,
        'Status Wawancara': item.interview_status || 'Belum Dijadwalkan',
        'Nilai Wawancara': item.interview_score ?? 'N/A',
        'Sesi Wawancara': wawancara?.status || 'N/A',
        'Skor Sesi Wawancara': wawancara?.status === 'completed' ? wawancara.score.toFixed(2) : 'N/A',
        'Status Ujian': item.exam_status || 'Belum Ujian',
        'Percobaan Ujian': item.exam_attempts_count || 0,
        'Nilai Ujian': item.exam_score ?? 'N/A',
        'Status Uang Masuk': item.entrance_fee_status || 'N/A',
        'Uang Masuk Dibayar': item.entrance_fee_paid || 0,
        'Total Uang Masuk': item.entrance_fee_total || 0,
        'Status Biaya Admin': item.administration_fee_status || 'N/A',
        'Biaya Admin Dibayar': item.administration_fee_paid || 0,
        'Total Biaya Admin': item.administration_fee_total || 0,
        'Nilai Akhir': item.final_score ?? 'N/A'
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'User Monitoring');

    const date = new Date().toISOString().split('T')[0];
    XLSX.writeFile(workbook, `Monitoring_Siswa_${date}.xlsx`);
  };

  const activeFilterCount = Object.values(filters).filter((v) => v !== 'all').length;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3">
        <Loader2 className="h-8 w-8 text-blue-600 animate-spin" />
        <div className="text-slate-600">Memuat data monitoring siswa...</div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {toastMsg && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-emerald-900 font-medium">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 flex-shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMsg(null)}
            className="text-emerald-700 hover:text-emerald-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-red-800">
            <AlertCircle className="h-4 w-4 text-red-600 flex-shrink-0" />
            <span>{error}</span>
          </div>
          <button
            onClick={fetchMonitoringData}
            className="text-sm font-medium text-red-700 hover:text-red-900 underline"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {/* 1-Click Quick Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all' as QuickTab, label: 'Semua Siswa', count: tabCounts.all },
            { id: 'needs_action' as QuickTab, label: 'Perlu Tindakan', count: tabCounts.needs_action },
            { id: 'unpaid' as QuickTab, label: 'Belum Lunas', count: tabCounts.unpaid },
            { id: 'approved' as QuickTab, label: 'Diterima', count: tabCounts.approved }
          ].map((tab) => {
            const active = quickTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setQuickTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-sm font-medium transition-colors flex items-center gap-2 border ${
                  active
                    ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                    active ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* View Mode Toggle */}
        <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => setViewMode('cards')}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1.5 transition-colors ${
              viewMode === 'cards'
                ? 'bg-white text-slate-800 shadow-sm'
                : 'text-slate-600 hover:text-slate-800'
            }`}
          >
            <LayoutGrid className="h-4 w-4" />
            Tampilan Kartu
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1.5 transition-colors ${
              viewMode === 'table'
                ? 'bg-white text-slate-800 shadow-sm'
                : 'text-slate-600 hover:text-slate-800'
            }`}
          >
            <TableIcon className="h-4 w-4" />
            Tabel Ringkas
          </button>
        </div>
      </div>

      {/* Search & Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex-1 min-w-[240px] relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari nama siswa, no. registrasi, email, atau no. HP..."
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className="px-4 py-2.5 bg-white border border-slate-300 text-slate-700 rounded-xl hover:bg-slate-50 transition-colors flex items-center gap-2 text-sm font-medium"
          >
            <Filter className="h-4 w-4" />
            Filter Lanjutan
            {activeFilterCount > 0 && (
              <span className="px-1.5 py-0.5 bg-blue-600 text-white text-xs rounded-full">
                {activeFilterCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={fetchMonitoringData}
            className="px-4 py-2.5 bg-white border border-slate-300 text-slate-700 rounded-xl hover:bg-slate-50 transition-colors flex items-center gap-2 text-sm font-medium"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
          <button
            type="button"
            onClick={exportToExcel}
            className="px-4 py-2.5 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-colors flex items-center gap-2 text-sm font-medium"
          >
            <Download className="h-4 w-4" />
            Export Excel
          </button>
        </div>
      </div>

      {/* Collapsible Advanced Filters */}
      {showFilters && (
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between mb-4">
            <h4 className="font-medium text-slate-800">Filter Lanjutan</h4>
            {(activeFilterCount > 0 || quickTab !== 'all' || searchTerm) && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-sm text-blue-600 hover:text-blue-700 flex items-center gap-1"
              >
                <X className="h-3 w-3" />
                Reset Semua Filter
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Status Formulir</label>
              <select
                value={filters.formStatus}
                onChange={(e) => setFilters({ ...filters, formStatus: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              >
                <option value="all">Semua</option>
                <option value="draft">Draft</option>
                <option value="submitted">Terkirim</option>
                <option value="reviewed">Direview</option>
                <option value="approved">Diterima</option>
                <option value="rejected">Ditolak</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Status Wawancara</label>
              <select
                value={filters.interviewStatus}
                onChange={(e) => setFilters({ ...filters, interviewStatus: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              >
                <option value="all">Semua</option>
                <option value="not_scheduled">Belum Dijadwalkan</option>
                <option value="pending_review">Menunggu Review</option>
                <option value="approved">Disetujui</option>
                <option value="scheduled">Dijadwalkan</option>
                <option value="completed">Selesai</option>
                <option value="rejected">Ditolak</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Status Ujian</label>
              <select
                value={filters.examStatus}
                onChange={(e) => setFilters({ ...filters, examStatus: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              >
                <option value="all">Semua</option>
                <option value="not_assigned">Belum Ujian</option>
                <option value="in_progress">Sedang Ujian</option>
                <option value="completed">Lulus</option>
                <option value="failed">Tidak Lulus</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Status Pembayaran</label>
              <select
                value={filters.paymentStatus}
                onChange={(e) => setFilters({ ...filters, paymentStatus: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              >
                <option value="all">Semua</option>
                <option value="unpaid">Ada Belum Bayar</option>
                <option value="partial">Ada Cicilan</option>
                <option value="paid">Sudah Lunas</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Unduh Dokumen</label>
              <select
                value={filters.documentStatus}
                onChange={(e) => setFilters({ ...filters, documentStatus: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              >
                <option value="all">Semua</option>
                <option value="none">Belum Unduh</option>
                <option value="partial">Sebagian</option>
                <option value="complete">Lengkap</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Content Area: Progress Cards or Compact Table */}
      {filteredData.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <p className="text-slate-600 font-medium">Tidak ada data siswa yang sesuai filter.</p>
          {(activeFilterCount > 0 || quickTab !== 'all' || searchTerm) && (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-3 text-sm text-blue-600 hover:underline font-medium"
            >
              Reset Filter
            </button>
          )}
        </div>
      ) : viewMode === 'cards' ? (
        <div className="space-y-4">
          {filteredData.map((item) => {
            const wawancara = item.applicant_id ? wawancaraMap[item.applicant_id] : undefined;
            const completedSteps = getProgressCompletedCount(item);
            const isBusy =
              busyRowId === item.applicant_id || busyRowId === item.user_id;
            const effectiveInterviewStatus =
              item.interview_status || item.latest_interview_request_status;
            const displayedInterviewScore =
              item.interview_score !== null && item.interview_score !== undefined
                ? item.interview_score
                : wawancara?.status === 'completed'
                ? wawancara.score
                : null;

            return (
              <div
                key={item.applicant_id || item.profile_id}
                className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm hover:border-blue-300 transition-colors space-y-4"
              >
                {/* Card Header */}
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="h-11 w-11 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center flex-shrink-0 text-sm">
                      {getInitials(item.full_name)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base font-bold text-slate-800 truncate">
                          {item.full_name || 'Tanpa Nama'}
                        </h3>
                        {item.registration_number && (
                          <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-xs font-mono">
                            {item.registration_number}
                          </span>
                        )}
                        {item.applicant_id && (
                          <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full text-xs font-medium">
                            {completedSteps}/4 Tahap Selesai
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 mt-1">
                        {item.email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="h-3.5 w-3.5" />
                            {item.email}
                          </span>
                        )}
                        {item.phone_number && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3.5 w-3.5" />
                            {item.phone_number}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div>
                    {item.applicant_id ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setDrawerUserId(item.user_id)}
                        className="px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50"
                      >
                        <Edit3 className="h-4 w-4" />
                        Isi / Ubah Progres
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleCreateApplicantRecord(item)}
                        className="px-4 py-2 bg-amber-600 text-white rounded-xl hover:bg-amber-700 transition-colors text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <UserPlus className="h-4 w-4" />
                        )}
                        Buat Data Pendaftar
                      </button>
                    )}
                  </div>
                </div>

                {/* Card Body */}
                {!item.applicant_id ? (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-center justify-between gap-3 flex-wrap">
                    <p className="text-sm text-amber-900">
                      Siswa ini baru membuat akun dan belum mengisi formulir pendaftaran. Klik{' '}
                      <strong>&quot;Buat Data Pendaftar&quot;</strong> jika guru ingin langsung mengisi progresnya.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                      {/* Step 1: Formulir */}
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between gap-2.5">
                        <div className="space-y-2">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                            <FileText className="h-3.5 w-3.5 text-blue-600" />
                            1. Formulir
                          </div>
                          <div>
                            <MonitoringStatusBadge status={item.form_status} type="form" />
                          </div>
                        </div>
                        {(item.form_status === 'submitted' || item.form_status === 'reviewed') && (
                          <div className="flex gap-1.5 pt-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleQuickFormStatus(item, 'approved')}
                              className="flex-1 px-2.5 py-1.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 text-xs font-medium inline-flex items-center justify-center gap-1 disabled:opacity-50"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Terima
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleQuickFormStatus(item, 'rejected')}
                              className="flex-1 px-2.5 py-1.5 bg-white border border-red-300 text-red-600 rounded-lg hover:bg-red-50 text-xs font-medium inline-flex items-center justify-center gap-1 disabled:opacity-50"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Tolak
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Step 2: Wawancara */}
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between gap-2.5">
                        <div className="space-y-2">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                            <MessageSquare className="h-3.5 w-3.5 text-purple-600" />
                            2. Wawancara
                          </div>
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <MonitoringStatusBadge status={effectiveInterviewStatus} type="interview" />
                            {displayedInterviewScore !== null && (
                              <span className="text-xs font-semibold text-slate-700">
                                Nilai: {Number(displayedInterviewScore).toFixed(1)}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="pt-1">
                          {effectiveInterviewStatus === 'scheduled' ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleQuickInterviewComplete(item)}
                              className="w-full px-2.5 py-1.5 bg-purple-600 text-white rounded-lg hover:bg-purple-700 text-xs font-medium disabled:opacity-50"
                            >
                              Tandai Selesai
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setDrawerUserId(item.user_id)}
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-100 text-xs font-medium"
                            >
                              Isi Status / Nilai
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Step 3: Ujian */}
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between gap-2.5">
                        <div className="space-y-2">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                            <GraduationCap className="h-3.5 w-3.5 text-amber-600" />
                            3. Ujian
                          </div>
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <MonitoringStatusBadge status={item.exam_status} type="exam" />
                            {item.exam_score !== null && item.exam_score !== undefined && (
                              <span className="text-xs font-semibold text-slate-700">
                                Nilai: {Number(item.exam_score).toFixed(1)}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => setDrawerUserId(item.user_id)}
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-100 text-xs font-medium"
                          >
                            Isi Status / Nilai
                          </button>
                        </div>
                      </div>

                      {/* Step 4: Pembayaran */}
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between gap-2.5">
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase tracking-wide">
                            <Wallet className="h-3.5 w-3.5 text-teal-600" />
                            4. Pembayaran
                          </div>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-slate-600">Uang Masuk:</span>
                            <MonitoringStatusBadge status={item.entrance_fee_status} type="payment" />
                          </div>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-slate-600">Biaya Admin:</span>
                            <MonitoringStatusBadge status={item.administration_fee_status} type="payment" />
                          </div>
                        </div>
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              setPaymentModal({
                                applicantId: item.applicant_id!,
                                applicantName: item.full_name || 'Siswa',
                                paymentType: 'entrance_fee'
                              })
                            }
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-100 text-xs font-medium"
                          >
                            Catat Pembayaran
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Card Footer Info */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs text-slate-600">
                      <div className="flex flex-wrap items-center gap-4">
                        <span>
                          Nilai Akhir:{' '}
                          <strong className="text-slate-800">
                            {item.final_score !== null && item.final_score !== undefined
                              ? Number(item.final_score).toFixed(1)
                              : 'Belum diisi'}
                          </strong>
                        </span>
                        <span>
                          Total Dibayar:{' '}
                          <strong className="text-slate-800">
                            {formatRupiahShort(
                              (Number(item.entrance_fee_paid) || 0) +
                                (Number(item.administration_fee_paid) || 0)
                            )}
                          </strong>
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span>Dokumen:</span>
                        <DocumentDownloadStatus
                          applicantId={item.applicant_id}
                          downloadedCount={item.documents_downloaded_count || 0}
                          totalCount={item.total_documents_count || 0}
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* Compact 7-Column Table View */
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Siswa
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Formulir
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Wawancara
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Ujian
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Pembayaran
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Nilai Akhir
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredData.map((item) => (
                  <tr
                    key={item.applicant_id || item.profile_id}
                    className="hover:bg-slate-50 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800">{item.full_name || 'N/A'}</div>
                      <div className="text-xs text-slate-500">
                        {item.registration_number ? `${item.registration_number} • ` : ''}
                        {item.email}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <MonitoringStatusBadge status={item.form_status} type="form" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        <MonitoringStatusBadge
                          status={item.interview_status || item.latest_interview_request_status}
                          type="interview"
                        />
                        {item.interview_score !== null && item.interview_score !== undefined && (
                          <span className="text-xs text-slate-600">
                            Nilai: {Number(item.interview_score).toFixed(1)}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-1">
                        <MonitoringStatusBadge status={item.exam_status} type="exam" />
                        {item.exam_score !== null && item.exam_score !== undefined && (
                          <span className="text-xs text-slate-600">
                            Nilai: {Number(item.exam_score).toFixed(1)}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {item.applicant_id ? (
                        <div className="space-y-1.5">
                          <PaymentStatusCell
                            status={item.entrance_fee_status}
                            paidAmount={item.entrance_fee_paid}
                            totalAmount={item.entrance_fee_total}
                            onClick={() =>
                              setPaymentModal({
                                applicantId: item.applicant_id!,
                                applicantName: item.full_name || 'Siswa',
                                paymentType: 'entrance_fee'
                              })
                            }
                          />
                          <PaymentStatusCell
                            status={item.administration_fee_status}
                            paidAmount={item.administration_fee_paid}
                            totalAmount={item.administration_fee_total}
                            onClick={() =>
                              setPaymentModal({
                                applicantId: item.applicant_id!,
                                applicantName: item.full_name || 'Siswa',
                                paymentType: 'administration_fee'
                              })
                            }
                          />
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm font-semibold text-slate-800">
                      {item.final_score !== null && item.final_score !== undefined
                        ? Number(item.final_score).toFixed(1)
                        : '-'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {item.applicant_id ? (
                        <button
                          type="button"
                          onClick={() => setDrawerUserId(item.user_id)}
                          className="px-3 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-xs font-medium"
                        >
                          Isi Progres
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyRowId === item.user_id}
                          onClick={() => handleCreateApplicantRecord(item)}
                          className="px-3 py-1.5 bg-amber-600 text-white rounded-lg hover:bg-amber-700 text-xs font-medium disabled:opacity-50"
                        >
                          Buat Data
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between text-sm text-slate-600">
        <div>
          Menampilkan {filteredData.length} dari {data.length} siswa
        </div>
      </div>

      {activeDrawerStudent && (
        <StudentProgressDrawer
          key={`${activeDrawerStudent.applicant_id}-${activeDrawerStudent.form_status}-${activeDrawerStudent.interview_status}-${activeDrawerStudent.exam_status}`}
          student={activeDrawerStudent}
          wawancaraAutoScore={
            activeDrawerStudent.applicant_id
              ? wawancaraMap[activeDrawerStudent.applicant_id] || null
              : null
          }
          onClose={() => setDrawerUserId(null)}
          onSaved={async (msg) => {
            setDrawerUserId(null);
            await fetchMonitoringData();
            showToast(msg);
          }}
          onOpenPayment={(paymentType) => {
            if (!activeDrawerStudent.applicant_id) return;
            setPaymentModal({
              applicantId: activeDrawerStudent.applicant_id,
              applicantName: activeDrawerStudent.full_name || 'Siswa',
              paymentType
            });
          }}
        />
      )}

      {paymentModal && (
        <PaymentUpdateModal
          applicantId={paymentModal.applicantId}
          applicantName={paymentModal.applicantName}
          initialPaymentType={paymentModal.paymentType}
          defaultSendWhatsApp={false}
          onClose={() => setPaymentModal(null)}
          onSuccess={() => {
            fetchMonitoringData();
            showToast(`Data pembayaran ${paymentModal.applicantName} berhasil diperbarui.`);
          }}
        />
      )}
    </div>
  );
};
