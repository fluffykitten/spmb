import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Calendar,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Video,
} from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';
import {
  fetchInterviewerPortalData,
  InterviewerPortalData,
  InterviewerScheduleItem,
} from '../../lib/interviewerPortal';

type ScheduleFilter = 'all' | 'today' | 'upcoming' | 'completed';

export default function InterviewerPortalPage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { isEditorial, isHeritage } = useTheme();

  const [data, setData] = useState<InterviewerPortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<ScheduleFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const loadData = async () => {
    if (!token) {
      setError('Token link pewawancara tidak ditemukan');
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const res = await fetchInterviewerPortalData(token);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat jadwal pewawancara');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [token]);

  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`;

  const schedules = data?.schedules || [];

  const counts = useMemo(() => {
    const today = schedules.filter((s) => s.proposed_date === todayIso).length;
    const upcoming = schedules.filter(
      (s) => s.proposed_date && s.proposed_date > todayIso && s.scoring_status !== 'completed',
    ).length;
    const completed = schedules.filter((s) => s.scoring_status === 'completed').length;
    const pending = schedules.filter((s) => s.scoring_status !== 'completed').length;
    return {
      all: schedules.length,
      today,
      upcoming,
      completed,
      pending,
    };
  }, [schedules, todayIso]);

  const filteredSchedules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return schedules.filter((item) => {
      if (filter === 'today' && item.proposed_date !== todayIso) return false;
      if (
        filter === 'upcoming' &&
        (!item.proposed_date || item.proposed_date <= todayIso || item.scoring_status === 'completed')
      ) {
        return false;
      }
      if (filter === 'completed' && item.scoring_status !== 'completed') return false;

      if (!q) return true;
      return (
        item.candidate_name.toLowerCase().includes(q) ||
        (item.registration_number || '').toLowerCase().includes(q) ||
        (item.origin_school || '').toLowerCase().includes(q)
      );
    });
  }, [schedules, filter, searchQuery, todayIso]);

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return 'Tanggal belum ditentukan';
    const parsed = new Date(`${dateStr}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return dateStr;
    return parsed.toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  const formatTimeRange = (start: string | null, end: string | null) => {
    if (!start && !end) return 'Waktu belum ditentukan';
    const s = start ? start.slice(0, 5) : '--:--';
    const e = end ? end.slice(0, 5) : '--:--';
    return `${s} – ${e} WIB`;
  };

  const renderScoringBadge = (item: InterviewerScheduleItem) => {
    if (item.scoring_status === 'completed') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border border-[#E5E5E5] bg-emerald-50 text-emerald-700">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
          Selesai ({Number(item.weighted_score || 0).toFixed(2)}/5)
        </span>
      );
    }
    if (item.scoring_status === 'in_progress' || item.scoring_status === 'draft') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border border-[#E5E5E5] bg-amber-50 text-amber-700">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
          Draft Tersimpan
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border border-[#E5E5E5] bg-slate-100 text-slate-700">
        <span className="h-1.5 w-1.5 rounded-full bg-neutral-400" />
        Belum Dinilai
      </span>
    );
  };

  const pageBg = isHeritage ? 'bg-[#FAF8F5]' : isEditorial ? 'bg-white' : 'bg-slate-50';

  if (loading) {
    return (
      <div className={`min-h-screen ${pageBg} flex items-center justify-center p-4`}>
        <div className="text-center space-y-3">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600 mx-auto" />
          <p className="text-sm text-slate-600">Memuat jadwal wawancara...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className={`min-h-screen ${pageBg} flex items-center justify-center p-4`}>
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 text-center space-y-4">
          <div className="h-12 w-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto">
            <AlertCircle className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">Link Tidak Dapat Diakses</h1>
            <p className="text-sm text-slate-600 mt-1">
              {error || 'Link pewawancara tidak valid atau sudah dinonaktifkan oleh admin.'}
            </p>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700"
          >
            Coba Lagi
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen ${pageBg}`}>
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <span>{data.school_name}</span>
              <span>·</span>
              <span>Portal Pewawancara (Tanpa Login)</span>
            </div>
            <h1 className="text-xl font-bold text-slate-900 mt-0.5">{data.interviewer.full_name}</h1>
            {data.interviewer.specialization && (
              <p className="text-xs text-slate-500">{data.interviewer.specialization}</p>
            )}
          </div>

          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2 border border-slate-200 rounded-lg text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 self-start sm:self-auto"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Total Jadwal</p>
            <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{counts.all}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Hari Ini</p>
            <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{counts.today}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Perlu Dinilai</p>
            <p className="text-2xl font-bold text-amber-600 mt-1 tabular-nums">{counts.pending}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Selesai</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1 tabular-nums">{counts.completed}</p>
          </div>
        </div>

        {/* Filter & Search */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: `Semua (${counts.all})` },
                { id: 'today', label: `Hari Ini (${counts.today})` },
                { id: 'upcoming', label: `Mendatang (${counts.upcoming})` },
                { id: 'completed', label: `Selesai (${counts.completed})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors tabular-nums ${
                  filter === tab.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama atau no. daftar..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Schedule List */}
        {filteredSchedules.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-500 text-sm">
            Belum ada jadwal wawancara pada filter ini.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredSchedules.map((item) => {
              const isToday = item.proposed_date === todayIso;
              const actionLabel =
                item.scoring_status === 'completed'
                  ? 'Lihat & Edit Hasil'
                  : item.scoring_status === 'in_progress' || item.scoring_status === 'draft'
                    ? 'Lanjutkan Penilaian'
                    : 'Mulai Nilai';

              return (
                <div
                  key={item.request_id}
                  className={`bg-white border rounded-xl p-5 transition-colors ${
                    isToday ? 'border-blue-300' : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-2 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {isToday && (
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                            Hari Ini
                          </span>
                        )}
                        {renderScoringBadge(item)}
                        {item.registration_number && (
                          <span className="text-xs font-mono text-slate-500 tabular-nums">
                            {item.registration_number}
                          </span>
                        )}
                      </div>

                      <div>
                        <h2 className="text-lg font-bold text-slate-900">{item.candidate_name}</h2>
                        {item.origin_school && (
                          <p className="text-xs text-slate-500 mt-0.5">Asal Sekolah: {item.origin_school}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 tabular-nums">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          {formatDate(item.proposed_date)}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          {formatTimeRange(item.proposed_time_start, item.proposed_time_end)}
                        </span>
                        <span className="inline-flex items-center gap-1.5 capitalize">
                          {item.proposed_type === 'online' ? (
                            <Video className="h-3.5 w-3.5 text-blue-500" />
                          ) : (
                            <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                          )}
                          {item.proposed_type || 'offline'}
                        </span>
                      </div>

                      {item.final_recommendation && item.scoring_status === 'completed' && (
                        <p className="text-xs text-slate-700">
                          Rekomendasi: <span className="font-semibold">{item.final_recommendation}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 flex-shrink-0">
                      {item.proposed_type === 'online' && item.meeting_link && (
                        <a
                          href={item.meeting_link}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Link Meeting
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => navigate(`/interviewer/${token}/session/${item.request_id}`)}
                        className="inline-flex items-center justify-center px-4 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
                      >
                        {actionLabel}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
