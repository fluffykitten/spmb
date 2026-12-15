import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  Loader2,
  Save,
  Sparkles,
  Video,
} from 'lucide-react';
import StarRating from '../../components/shared/StarRating';
import AutosaveIndicator from '../../components/shared/AutosaveIndicator';
import { QuickNoteChips } from '../../components/shared/QuickNoteChips';
import { VoiceInputButton } from '../../components/shared/VoiceInputButton';
import { useAutosave } from '../../hooks/useAutosave';
import { getRecommendation } from '../../lib/scoring';
import {
  appendVoiceTranscript,
  DEFAULT_CRITERIA_QUICK_TAGS,
  DEFAULT_QUESTION_QUICK_TAGS,
  GENERAL_QUICK_TAG_GROUPS,
  generateInterviewSummary,
} from '../../lib/interviewHelpers';
import { useTheme } from '../../contexts/ThemeContext';
import {
  fetchInterviewerSession,
  InterviewCriteriaItem,
  InterviewerSessionData,
  InterviewQuestionItem,
  saveInterviewerSession,
} from '../../lib/interviewerPortal';

interface CriteriaSection {
  criteria: InterviewCriteriaItem;
  questions: InterviewQuestionItem[];
  expanded: boolean;
}

export default function InterviewerSessionPublicPage() {
  const { token, requestId } = useParams<{ token: string; requestId: string }>();
  const navigate = useNavigate();
  const { isEditorial, isHeritage } = useTheme();

  const [session, setSession] = useState<InterviewerSessionData | null>(null);
  const [sections, setSections] = useState<CriteriaSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [hasEdited, setHasEdited] = useState(false);

  const [generalNotes, setGeneralNotes] = useState('');
  const [scores, setScores] = useState<Record<string, { score: number; notes: string }>>({});
  const [questionScores, setQuestionScores] = useState<Record<string, number>>({});
  const [questionNotes, setQuestionNotes] = useState<
    Record<string, { question_text: string; answer_text: string }>
  >({});

  const loadSession = useCallback(async () => {
    if (!token || !requestId) {
      setError('Parameter sesi wawancara tidak lengkap');
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const data = await fetchInterviewerSession(token, requestId);
      setSession(data);

      setGeneralNotes(data.interview.general_notes || '');

      const savedQuestionScores = data.interview.autosave_data?.question_scores;
      if (savedQuestionScores && typeof savedQuestionScores === 'object') {
        setQuestionScores(savedQuestionScores);
      }

      const initScores: Record<string, { score: number; notes: string }> = {};
      for (const c of data.criteria) {
        initScores[c.id] = { score: 0, notes: '' };
      }
      for (const s of data.scores) {
        initScores[s.criteria_id] = { score: s.score, notes: s.notes || '' };
      }
      setScores(initScores);

      const initNotes: Record<string, { question_text: string; answer_text: string }> = {};
      for (const q of data.questions) {
        initNotes[q.id] = { question_text: q.question_text, answer_text: '' };
      }
      for (const n of data.notes) {
        if (n.question_id) {
          initNotes[n.question_id] = {
            question_text: n.question_text,
            answer_text: n.answer_text || '',
          };
        }
      }
      setQuestionNotes(initNotes);

      const builtSections: CriteriaSection[] = data.criteria.map((c, idx) => ({
        criteria: c,
        questions: data.questions.filter((q) => q.criteria_id === c.id),
        expanded: idx === 0,
      }));
      setSections(builtSections);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat sesi penilaian');
    } finally {
      setLoading(false);
    }
  }, [token, requestId]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const { totalScore, weightedScore } = useMemo(() => {
    const criteriaList = sections.map((s) => s.criteria);
    const activeScores = Object.entries(scores).filter(([, v]) => v.score > 0);
    if (activeScores.length === 0 || criteriaList.length === 0) {
      return { totalScore: 0, weightedScore: 0 };
    }

    let rawSum = 0;
    let wSum = 0;
    let wTotal = 0;

    for (const [cid, val] of activeScores) {
      const crit = criteriaList.find((c) => c.id === cid);
      if (!crit) continue;
      rawSum += val.score;
      wSum += val.score * crit.weight;
      wTotal += crit.weight;
    }

    return {
      totalScore: Math.round((rawSum / activeScores.length) * 100) / 100,
      weightedScore: wTotal > 0 ? Math.round((wSum / wTotal) * 100) / 100 : 0,
    };
  }, [scores, sections]);

  const recommendation = getRecommendation(weightedScore);

  const buildPayload = useCallback(() => {
    const scoreEntries = Object.entries(scores).map(([criteria_id, val]) => ({
      criteria_id,
      score: val.score,
      notes: val.notes || '',
    }));

    const noteEntries = Object.entries(questionNotes)
      .filter(([, val]) => val.answer_text.trim() !== '')
      .map(([question_id, val]) => ({
        question_id,
        question_text: val.question_text,
        answer_text: val.answer_text,
      }));

    return {
      candidate_name: session?.interview.candidate_name || 'Calon Siswa',
      general_notes: generalNotes,
      total_score: totalScore,
      weighted_score: weightedScore,
      final_recommendation: recommendation.label,
      autosave_data: {
        general_notes: generalNotes,
        scores,
        question_scores: questionScores,
        notes: questionNotes,
      },
      scores: scoreEntries,
      notes: noteEntries,
    };
  }, [
    session,
    generalNotes,
    totalScore,
    weightedScore,
    recommendation.label,
    scores,
    questionScores,
    questionNotes,
  ]);

  const handleAutosave = useCallback(async () => {
    if (!token || !requestId || !session) return;
    await saveInterviewerSession(token, requestId, buildPayload(), false);
  }, [token, requestId, session, buildPayload]);

  const { status: autosaveStatus } = useAutosave({
    data: { generalNotes, scores, questionScores, questionNotes },
    onSave: handleAutosave,
    interval: 2500,
    enabled: Boolean(session) && hasEdited,
  });

  const handleCriteriaScoreChange = (criteriaId: string, score: number) => {
    setHasEdited(true);
    setScores((prev) => ({
      ...prev,
      [criteriaId]: { ...prev[criteriaId], score },
    }));
  };

  const handleCriteriaNotesChange = (criteriaId: string, notes: string) => {
    setHasEdited(true);
    setScores((prev) => ({
      ...prev,
      [criteriaId]: { ...prev[criteriaId], notes },
    }));
  };

  const handleQuestionScoreChange = (criteriaId: string, questionId: string, qScore: number) => {
    setHasEdited(true);
    const updatedQ = { ...questionScores, [questionId]: qScore };
    setQuestionScores(updatedQ);

    const section = sections.find((s) => s.criteria.id === criteriaId);
    if (section) {
      const rated = section.questions
        .map((q) => updatedQ[q.id] || 0)
        .filter((s) => s > 0);
      if (rated.length > 0) {
        const avg = Math.round(rated.reduce((a, b) => a + b, 0) / rated.length);
        setScores((prev) => ({
          ...prev,
          [criteriaId]: { ...prev[criteriaId], score: avg },
        }));
      }
    }
  };

  const handleQuestionNoteChange = (questionId: string, questionText: string, answerText: string) => {
    setHasEdited(true);
    setQuestionNotes((prev) => ({
      ...prev,
      [questionId]: { question_text: questionText, answer_text: answerText },
    }));
  };

  const toggleSection = (criteriaId: string) => {
    setSections((prev) =>
      prev.map((s) =>
        s.criteria.id === criteriaId ? { ...s, expanded: !s.expanded } : s,
      ),
    );
  };

  const handleManualSave = async (finalize: boolean) => {
    if (!token || !requestId || !session) return;

    const scoredCount = Object.values(scores).filter((s) => s.score > 0).length;
    if (finalize && scoredCount === 0) {
      setError('Berikan minimal 1 skor kriteria sebelum menyelesaikan wawancara.');
      return;
    }

    try {
      setSaving(true);
      setError(null);
      setNotice(null);
      const res = await saveInterviewerSession(token, requestId, buildPayload(), finalize);
      setHasEdited(false);
      setSession((prev) =>
        prev
          ? {
              ...prev,
              interview: {
                ...prev.interview,
                status: res.status as 'draft' | 'in_progress' | 'completed',
                total_score: res.total_score,
                weighted_score: res.weighted_score,
                final_recommendation: res.final_recommendation,
              },
            }
          : prev,
      );
      setNotice(
        finalize
          ? 'Hasil wawancara berhasil disimpan dan ditandai selesai. Anda masih dapat mengeditnya kapan saja lewat link ini.'
          : 'Draft penilaian berhasil disimpan.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan penilaian');
    } finally {
      setSaving(false);
    }
  };

  const pageBg = isHeritage ? 'bg-[#FAF8F5]' : isEditorial ? 'bg-white' : 'bg-slate-50';

  if (loading) {
    return (
      <div className={`min-h-screen ${pageBg} flex items-center justify-center p-4`}>
        <div className="text-center space-y-3">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600 mx-auto" />
          <p className="text-sm text-slate-600">Memuat formulir penilaian wawancara...</p>
        </div>
      </div>
    );
  }

  if (error && !session) {
    return (
      <div className={`min-h-screen ${pageBg} flex items-center justify-center p-4`}>
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 text-center space-y-4">
          <AlertCircle className="h-8 w-8 text-red-600 mx-auto" />
          <h1 className="text-lg font-bold text-slate-900">Gagal Memuat Sesi</h1>
          <p className="text-sm text-slate-600">{error}</p>
          <button
            type="button"
            onClick={() => navigate(`/interviewer/${token}`)}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700"
          >
            Kembali ke Daftar Jadwal
          </button>
        </div>
      </div>
    );
  }

  if (!session) return null;

  const isCompleted = session.interview.status === 'completed';

  return (
    <div className={`min-h-screen ${pageBg} pb-24`}>
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate(`/interviewer/${token}`)}
              className="p-2 text-slate-600 hover:bg-slate-100 rounded-lg flex-shrink-0"
              aria-label="Kembali ke daftar jadwal"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 truncate">
                {session.school_name} · {session.interviewer.full_name}
              </p>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                {session.interview.candidate_name}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-shrink-0">
            <AutosaveIndicator status={autosaveStatus} />
            <span
              className={`hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${
                isCompleted ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
              }`}
            >
              {isCompleted ? 'Selesai' : 'Penilaian Aktif'}
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {error && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 flex items-start gap-2.5">
            <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-start gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 flex-shrink-0 mt-0.5" />
            <span>{notice}</span>
          </div>
        )}

        {/* Candidate & Schedule Info */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">Informasi Calon Siswa</h2>
              <p className="text-xs text-slate-500 tabular-nums">
                No. Pendaftaran: {session.interview.candidate_registration_no || '-'}
              </p>
            </div>

            {session.request.proposed_type === 'online' && session.request.meeting_link && (
              <a
                href={session.request.meeting_link}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-xs font-medium hover:bg-blue-100 self-start"
              >
                <Video className="h-3.5 w-3.5" />
                Buka Meeting Online
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
            <div>
              <p className="text-xs text-slate-500">Asal Sekolah</p>
              <p className="font-medium text-slate-900">
                {session.interview.candidate_origin_school || '-'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Orang Tua / Wali</p>
              <p className="font-medium text-slate-900">
                {session.interview.candidate_parent_name || '-'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Jadwal</p>
              <p className="font-medium text-slate-900 tabular-nums flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                {session.request.proposed_date || '-'} ·{' '}
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                {session.request.proposed_time_start
                  ? session.request.proposed_time_start.slice(0, 5)
                  : '--:--'}
              </p>
            </div>
          </div>
        </section>

        {/* Score Summary Bar */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <div>
              <p className="text-xs text-slate-500">Rata-rata</p>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">
                {totalScore.toFixed(2)} <span className="text-sm font-normal text-slate-400">/ 5</span>
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Skor Tertimbang</p>
              <p className="text-2xl font-bold text-blue-600 tabular-nums">
                {weightedScore.toFixed(2)} <span className="text-sm font-normal text-slate-400">/ 5</span>
              </p>
            </div>
          </div>

          <div
            className="px-3.5 py-1.5 rounded-full text-xs font-semibold"
            style={{
              backgroundColor: `${recommendation.color}18`,
              color: recommendation.color,
            }}
          >
            {weightedScore > 0 ? recommendation.label : 'Belum Ada Skor'}
          </div>
        </section>

        {/* Criteria & Question Bank Sections */}
        <section className="space-y-4">
          {sections.map((section, sIdx) => {
            const c = section.criteria;
            const currentScore = scores[c.id]?.score || 0;
            const currentNotes = scores[c.id]?.notes || '';

            return (
              <div key={c.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70 border-b border-slate-100">
                  <button
                    type="button"
                    onClick={() => toggleSection(c.id)}
                    className="flex items-start gap-2.5 text-left min-w-0"
                  >
                    {section.expanded ? (
                      <ChevronDown className="h-5 w-5 text-slate-500 flex-shrink-0 mt-0.5" />
                    ) : (
                      <ChevronRight className="h-5 w-5 text-slate-500 flex-shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-400 tabular-nums">
                          {String(sIdx + 1).padStart(2, '0')}
                        </span>
                        <h3 className="text-base font-bold text-slate-900">{c.name}</h3>
                        <span className="text-xs px-2 py-0.5 rounded bg-slate-200/70 text-slate-700 tabular-nums">
                          Bobot {c.weight}
                        </span>
                      </div>
                      {c.description && (
                        <p className="text-xs text-slate-600 mt-1">{c.description}</p>
                      )}
                    </div>
                  </button>

                  <div className="pl-7 sm:pl-0 flex-shrink-0">
                    <StarRating
                      value={currentScore}
                      onChange={(val) => handleCriteriaScoreChange(c.id, val)}
                      size="md"
                    />
                  </div>
                </div>

                {section.expanded && (
                  <div className="p-4 sm:p-5 space-y-5">
                    {c.scoring_rubric && (
                      <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                        <span className="font-semibold flex items-center gap-1.5 text-slate-900 mb-1">
                          <BookOpen className="h-3.5 w-3.5" />
                          Rubrik Penilaian
                        </span>
                        <p className="whitespace-pre-wrap">{c.scoring_rubric}</p>
                      </div>
                    )}

                    {section.questions.length > 0 && (
                      <div className="space-y-4">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                          Daftar Pertanyaan ({section.questions.length})
                        </h4>
                        {section.questions.map((q, qIdx) => (
                          <div
                            key={q.id}
                            className="p-4 rounded-lg border border-slate-200 bg-white space-y-3"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                              <p className="text-sm font-semibold text-slate-900">
                                <span className="text-slate-400 mr-1.5 tabular-nums">
                                  {qIdx + 1}.
                                </span>
                                {q.question_text}
                              </p>
                              <div className="flex-shrink-0">
                                <StarRating
                                  value={questionScores[q.id] || 0}
                                  onChange={(val) => handleQuestionScoreChange(c.id, q.id, val)}
                                  size="sm"
                                  showLabel={false}
                                />
                              </div>
                            </div>

                            {q.answer_guide && (
                              <details className="text-xs text-slate-600 bg-slate-50 rounded p-2.5 border border-slate-100">
                                <summary className="cursor-pointer font-medium text-slate-700">
                                  Lihat Panduan Jawaban
                                </summary>
                                <p className="mt-1.5 whitespace-pre-wrap">{q.answer_guide}</p>
                              </details>
                            )}

                            <QuickNoteChips
                              tags={
                                Array.isArray(q.quick_tags) && q.quick_tags.length > 0
                                  ? q.quick_tags
                                  : DEFAULT_QUESTION_QUICK_TAGS
                              }
                              currentText={questionNotes[q.id]?.answer_text || ''}
                              onChangeText={(nextText) =>
                                handleQuestionNoteChange(q.id, q.question_text, nextText)
                              }
                              compact
                            />

                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-medium text-slate-500">
                                  Catatan Jawaban
                                </span>
                                <VoiceInputButton
                                  onTranscript={(spoken) =>
                                    handleQuestionNoteChange(
                                      q.id,
                                      q.question_text,
                                      appendVoiceTranscript(
                                        questionNotes[q.id]?.answer_text || '',
                                        spoken,
                                      ),
                                    )
                                  }
                                />
                              </div>
                              <textarea
                                rows={2}
                                value={questionNotes[q.id]?.answer_text || ''}
                                onChange={(e) =>
                                  handleQuestionNoteChange(q.id, q.question_text, e.target.value)
                                }
                                placeholder="Ketuk tag di atas, gunakan dikte suara, atau catat manual..."
                                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <label className="block text-xs font-semibold text-slate-700">
                          Catatan Kriteria ({c.name})
                        </label>
                        <VoiceInputButton
                          onTranscript={(spoken) =>
                            handleCriteriaNotesChange(
                              c.id,
                              appendVoiceTranscript(currentNotes, spoken),
                            )
                          }
                        />
                      </div>
                      <QuickNoteChips
                        tags={
                          Array.isArray(c.quick_tags) && c.quick_tags.length > 0
                            ? c.quick_tags
                            : DEFAULT_CRITERIA_QUICK_TAGS
                        }
                        currentText={currentNotes}
                        onChangeText={(nextText) => handleCriteriaNotesChange(c.id, nextText)}
                      />
                      <textarea
                        rows={2}
                        value={currentNotes}
                        onChange={(e) => handleCriteriaNotesChange(c.id, e.target.value)}
                        placeholder={`Ketuk tag cepat di atas atau ketik/dikte catatan untuk ${c.name}...`}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </section>

        {/* General Notes */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-sm font-bold text-slate-900">
              Catatan Umum & Kesimpulan Pewawancara
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <VoiceInputButton
                size="sm"
                onTranscript={(spoken) => {
                  setHasEdited(true);
                  setGeneralNotes((prev) => appendVoiceTranscript(prev, spoken));
                }}
              />
              <button
                type="button"
                onClick={() => {
                  const summary = generateInterviewSummary({
                    candidateName: session.interview.candidate_name,
                    weightedScore,
                    recommendationLabel: recommendation.label,
                    criteria: sections.map((s) => s.criteria),
                    scores,
                  });
                  setHasEdited(true);
                  setGeneralNotes((prev) =>
                    prev.trim() ? `${prev.trim()}\n\n${summary}` : summary,
                  );
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-teal-200 bg-teal-50 text-teal-800 text-xs font-semibold hover:bg-teal-100 transition-colors"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Buat Ringkasan Otomatis
              </button>
            </div>
          </div>

          <QuickNoteChips
            groups={GENERAL_QUICK_TAG_GROUPS}
            currentText={generalNotes}
            onChangeText={(nextText) => {
              setHasEdited(true);
              setGeneralNotes(nextText);
            }}
          />

          <textarea
            rows={4}
            value={generalNotes}
            onChange={(e) => {
              setHasEdited(true);
              setGeneralNotes(e.target.value);
            }}
            placeholder="Ketuk tag cepat, klik Buat Ringkasan Otomatis, dikte dengan suara, atau ketik kesimpulan..."
            className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </section>
      </main>

      {/* Fixed Bottom Action Bar */}
      <footer className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="hidden sm:block text-xs text-slate-600 tabular-nums">
            Skor Tertimbang: <span className="font-bold text-slate-900">{weightedScore.toFixed(2)}</span> / 5
          </div>
          <div className="flex items-center gap-2.5 ml-auto w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={() => handleManualSave(false)}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-slate-300 bg-white text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              Simpan Draft
            </button>
            <button
              type="button"
              onClick={() => handleManualSave(true)}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {isCompleted ? 'Simpan Perubahan Hasil' : 'Selesaikan Wawancara'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
