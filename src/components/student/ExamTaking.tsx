import React, { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '../../lib/supabase';
import { Clock, Flag, ChevronLeft, ChevronRight, AlertCircle, CheckCircle, Send, X, Maximize, LayoutGrid } from 'lucide-react';
import { sendExamSubmittedNotification } from '../../lib/examNotifications';
import { RichContentRenderer, RichContentStyles } from '../shared/RichContentRenderer';
import { RichTextEditor } from '../shared/RichTextEditor';

interface Exam {
  id: string;
  title: string;
  instructions: string;
  duration_minutes: number;
  randomize_questions: boolean;
  randomize_options: boolean;
  enable_proctoring: boolean;
  require_fullscreen: boolean;
}

interface Question {
  id: string;
  question_type: 'multiple_choice' | 'true_false' | 'essay';
  question_text: string;
  question_image: string | null;
  points: number;
  order_index: number;
}

interface QuestionOption {
  id: string;
  question_id: string;
  option_text: string;
  option_image: string | null;
  is_correct?: boolean;
  order_index: number;
}

interface Answer {
  question_id: string;
  selected_option_id?: string;
  essay_answer?: string;
  is_flagged: boolean;
}

interface ExamTakingProps {
  examId: string;
  applicantId: string;
  tokenId: string;
  onComplete: () => void;
  onCancel: () => void;
}

function isEssayAnswered(html?: string | null): boolean {
  if (!html) return false;
  const plain = html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .trim();
  return plain.length > 0;
}

export const ExamTaking: React.FC<ExamTakingProps> = ({ examId, applicantId, tokenId, onComplete, onCancel }) => {
  const [exam, setExam] = useState<Exam | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [options, setOptions] = useState<Record<string, QuestionOption[]>>({});
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [resumedAttempt, setResumedAttempt] = useState<{ id: string; started_at: string } | null>(null);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [showSubmitModal, setShowSubmitModal] = useState<{ open: boolean; unanswered: number }>({
    open: false,
    unanswered: 0,
  });
  const [, setIsFullscreen] = useState(false);
  const [showInstructions, setShowInstructions] = useState(true);
  const [proctoringWarnings, setProctoringWarnings] = useState(0);
  const [showMobileNav, setShowMobileNav] = useState(false);

  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const autoSaveRef = useRef<NodeJS.Timeout | null>(null);
  const debounceSaveRef = useRef<NodeJS.Timeout | null>(null);
  const lastSaveRef = useRef<Date>(new Date());
  const deadlineMsRef = useRef<number>(0);
  const submittingRef = useRef(false);
  const startingRef = useRef(false);
  const examRef = useRef<Exam | null>(null);
  const attemptIdRef = useRef<string | null>(null);
  const answersRef = useRef<Record<string, Answer>>({});
  const timeRemainingRef = useRef<number>(0);
  const showInstructionsRef = useRef(true);
  const isCompletingExamRef = useRef(false);

  useEffect(() => {
    examRef.current = exam;
  }, [exam]);

  useEffect(() => {
    attemptIdRef.current = attemptId;
  }, [attemptId]);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    timeRemainingRef.current = timeRemaining;
  }, [timeRemaining]);

  useEffect(() => {
    showInstructionsRef.current = showInstructions;
  }, [showInstructions]);

  useEffect(() => {
    loadExam();

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (autoSaveRef.current) clearInterval(autoSaveRef.current);
      if (debounceSaveRef.current) clearTimeout(debounceSaveRef.current);
    };
  }, []);

  useEffect(() => {
    if (showInstructions || isCompletingExamRef.current) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [showInstructions]);

  useEffect(() => {
    if (!exam?.enable_proctoring) {
      console.log('[Proctoring] Skipping listener setup - proctoring not enabled or exam not loaded');
      return;
    }

    if (showInstructions) {
      console.log('[Proctoring] Skipping listener setup - still on instructions screen');
      return;
    }

    if (!attemptId) {
      console.log('[Proctoring] Skipping listener setup - no attemptId yet');
      return;
    }

    console.log('[Proctoring] Setting up listeners for attempt:', attemptId);
    setupProctoringListeners();

    return () => {
      console.log('[Proctoring] Cleaning up listeners on unmount');
      isCompletingExamRef.current = true;
      removeProctoringListeners();
    };
  }, [exam, showInstructions, attemptId]);

  const loadExam = async () => {
    try {
      setLoading(true);

      const { data: examData, error: examError } = await supabase
        .from('exams')
        .select('*')
        .eq('id', examId)
        .single();

      if (examError) throw examError;
      setExam(examData);

      const { data: questionsData, error: questionsError } = await supabase
        .from('exam_questions')
        .select('*')
        .eq('exam_id', examId)
        .order('order_index', { ascending: true });

      if (questionsError) throw questionsError;

      let processedQuestions = questionsData || [];
      if (examData.randomize_questions) {
        processedQuestions = [...processedQuestions].sort(() => Math.random() - 0.5);
      }
      setQuestions(processedQuestions);

      if (processedQuestions.length > 0) {
        const questionIds = processedQuestions.map(q => q.id);
        const { data: optionsData, error: optionsError } = await supabase
          .from('exam_question_options_student')
          .select('id, question_id, option_text, option_image, order_index')
          .in('question_id', questionIds)
          .order('order_index', { ascending: true });

        if (optionsError) throw optionsError;

        const optionsByQuestion: Record<string, QuestionOption[]> = {};
        if (optionsData) {
          for (const option of optionsData) {
            if (!optionsByQuestion[option.question_id]) {
              optionsByQuestion[option.question_id] = [];
            }
            optionsByQuestion[option.question_id].push(option);
          }

          if (examData.randomize_options) {
            for (const qid in optionsByQuestion) {
              optionsByQuestion[qid] = [...optionsByQuestion[qid]].sort(() => Math.random() - 0.5);
            }
          }
        }
        setOptions(optionsByQuestion);
      }

      // Check if an in_progress attempt already exists to support seamless resume
      const { data: existingInProgress } = await supabase
        .from('exam_attempts')
        .select('id, started_at, time_remaining_seconds')
        .eq('exam_id', examId)
        .eq('applicant_id', applicantId)
        .eq('status', 'in_progress')
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existingInProgress) {
        const startedMs = new Date(existingInProgress.started_at).getTime();
        const deadlineMs = startedMs + examData.duration_minutes * 60_000;
        const remaining = Math.max(0, Math.floor((deadlineMs - Date.now()) / 1000));

        deadlineMsRef.current = deadlineMs;
        attemptIdRef.current = existingInProgress.id;
        timeRemainingRef.current = remaining;
        setResumedAttempt({ id: existingInProgress.id, started_at: existingInProgress.started_at });
        setAttemptId(existingInProgress.id);
        setTimeRemaining(remaining);

        const { data: savedAnswers } = await supabase
          .from('exam_answers')
          .select('question_id, selected_option_id, essay_answer, is_flagged')
          .eq('attempt_id', existingInProgress.id);

        if (savedAnswers && savedAnswers.length > 0) {
          const restored: Record<string, Answer> = {};
          for (const a of savedAnswers) {
            restored[a.question_id] = {
              question_id: a.question_id,
              selected_option_id: a.selected_option_id || undefined,
              essay_answer: a.essay_answer || undefined,
              is_flagged: Boolean(a.is_flagged),
            };
          }
          answersRef.current = restored;
          setAnswers(restored);
        }
      } else {
        setTimeRemaining(examData.duration_minutes * 60);
      }
    } catch (error) {
      console.error('Error loading exam:', error);
      alert('Gagal memuat data ujian');
      onCancel();
    } finally {
      setLoading(false);
    }
  };

  const startTimers = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (autoSaveRef.current) clearInterval(autoSaveRef.current);

    timerRef.current = setInterval(() => {
      const remaining = Math.max(0, Math.floor((deadlineMsRef.current - Date.now()) / 1000));
      timeRemainingRef.current = remaining;
      setTimeRemaining(remaining);
      if (remaining <= 0 && !submittingRef.current) {
        executeSubmitExam(true);
      }
    }, 1000);

    autoSaveRef.current = setInterval(() => {
      autoSaveAnswers();
    }, 30000);
  };

  const startExam = async () => {
    if (startingRef.current) return;
    startingRef.current = true;
    try {
      if (resumedAttempt) {
        if (exam?.require_fullscreen) {
          requestFullscreen();
        }
        setShowInstructions(false);
        const remainingNow = Math.max(0, Math.floor((deadlineMsRef.current - Date.now()) / 1000));
        timeRemainingRef.current = remainingNow;
        setTimeRemaining(remainingNow);
        if (remainingNow <= 0) {
          await executeSubmitExam(true);
          return;
        }
        startTimers();
        return;
      }

      console.log('Starting exam with token_id:', tokenId);

      const { count: existingAttemptsCount } = await supabase
        .from('exam_attempts')
        .select('*', { count: 'exact', head: true })
        .eq('exam_id', examId)
        .eq('applicant_id', applicantId);

      const initialDuration = exam?.duration_minutes ? exam.duration_minutes * 60 : 3600;

      const { data: attemptData, error: attemptError } = await supabase
        .from('exam_attempts')
        .insert({
          exam_id: examId,
          applicant_id: applicantId,
          attempt_number: (existingAttemptsCount || 0) + 1,
          status: 'in_progress',
          time_remaining_seconds: initialDuration,
          ip_address: null,
          user_agent: navigator.userAgent,
          token_id: tokenId || null
        })
        .select()
        .single();

      if (attemptError) {
        console.error('Error creating attempt:', attemptError);
        throw attemptError;
      }
      console.log('Exam attempt created:', attemptData.id);
      const startedMs = attemptData.started_at ? new Date(attemptData.started_at).getTime() : Date.now();
      deadlineMsRef.current = startedMs + initialDuration * 1000;
      attemptIdRef.current = attemptData.id;
      timeRemainingRef.current = initialDuration;
      setAttemptId(attemptData.id);

      if (exam?.require_fullscreen) {
        requestFullscreen();
      }

      setShowInstructions(false);
      startTimers();
    } catch (error) {
      console.error('Error starting exam:', error);
      alert('Gagal memulai ujian');
      onCancel();
    } finally {
      startingRef.current = false;
    }
  };

  const autoSaveAnswers = async (force = false) => {
    const activeAttemptId = attemptIdRef.current;
    if (!activeAttemptId) return;

    const now = new Date();
    if (!force && now.getTime() - lastSaveRef.current.getTime() < 15000) {
      return;
    }

    try {
      const answersToSave = Object.entries(answersRef.current).map(([questionId, answer]) => ({
        attempt_id: activeAttemptId,
        question_id: questionId,
        selected_option_id: answer.selected_option_id || null,
        essay_answer: answer.essay_answer || null,
        is_flagged: answer.is_flagged
      }));

      if (answersToSave.length > 0) {
        setSaveStatus('saving');
        const { error } = await supabase
          .from('exam_answers')
          .upsert(answersToSave, {
            onConflict: 'attempt_id,question_id'
          });

        if (error) {
          console.error('Error saving answers:', error);
          setSaveStatus('error');
          throw error;
        }

        await supabase
          .from('exam_attempts')
          .update({ time_remaining_seconds: timeRemainingRef.current })
          .eq('id', activeAttemptId);

        lastSaveRef.current = now;
        setSaveStatus('saved');
      }
    } catch (error) {
      console.error('Error auto-saving:', error);
      setSaveStatus('error');
      throw error;
    }
  };

  const handleSubmitExam = (isTimeout = false) => {
    if (submittingRef.current) return;
    const activeAttemptId = attemptIdRef.current;
    if (!activeAttemptId) {
      console.error('No attempt ID found');
      return;
    }

    if (!isTimeout) {
      const currentAnswers = answersRef.current;
      const unanswered = questions.filter((q) => {
        const a = currentAnswers[q.id];
        if (!a) return true;
        if (q.question_type === 'essay') return !isEssayAnswered(a.essay_answer);
        return !a.selected_option_id;
      }).length;

      setShowSubmitModal({ open: true, unanswered });
      return;
    }

    executeSubmitExam(true);
  };

  const executeSubmitExam = async (isTimeout = false) => {
    if (submittingRef.current) return;
    const activeAttemptId = attemptIdRef.current;
    if (!activeAttemptId) return;

    submittingRef.current = true;
    setShowSubmitModal({ open: false, unanswered: 0 });
    isCompletingExamRef.current = true;
    removeProctoringListeners();
    setSubmitting(true);

    try {
      if (timerRef.current) clearInterval(timerRef.current);
      if (autoSaveRef.current) clearInterval(autoSaveRef.current);
      if (debounceSaveRef.current) clearTimeout(debounceSaveRef.current);

      try {
        await autoSaveAnswers(true);
      } catch (saveError) {
        console.error('Failed to save answers before submit:', saveError);
        throw new Error('Gagal menyimpan jawaban sebelum submit. Silakan coba lagi.');
      }

      const { error: updateError } = await supabase
        .from('exam_attempts')
        .update({
          status: 'completed',
          submitted_at: new Date().toISOString(),
          time_remaining_seconds: timeRemainingRef.current
        })
        .eq('id', activeAttemptId);

      if (updateError) {
        console.error('Error updating attempt:', updateError);
        throw updateError;
      }

      const { error: calcError } = await supabase.rpc('calculate_exam_result', { p_attempt_id: activeAttemptId });

      if (calcError) {
        console.error('Error calculating result:', calcError);
        throw calcError;
      }

      sendExamSubmittedNotification(activeAttemptId).then(result => {
        if (!result.success) {
          console.warn('WhatsApp notification failed:', result.error);
        }
      }).catch(err => {
        console.warn('Error sending WhatsApp notification:', err);
      });

      if (isTimeout) {
        alert('Waktu ujian habis! Jawaban Anda telah otomatis tersimpan.');
      }

      exitFullscreen();
      onComplete();
    } catch (error) {
      console.error('Error submitting exam:', error);
      const errorMessage = error instanceof Error ? error.message : 'Gagal submit ujian. Silakan coba lagi.';
      alert(errorMessage);
      submittingRef.current = false;
      isCompletingExamRef.current = false;
      setupProctoringListeners();
      startTimers();
      setSubmitting(false);
    }
  };

  const setupProctoringListeners = () => {
    if (!exam?.enable_proctoring) return;

    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('copy', handleCopy);
    document.addEventListener('paste', handlePaste);
    window.addEventListener('blur', handleWindowBlur);
  };

  const removeProctoringListeners = () => {
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    document.removeEventListener('fullscreenchange', handleFullscreenChange);
    document.removeEventListener('contextmenu', handleContextMenu);
    document.removeEventListener('copy', handleCopy);
    document.removeEventListener('paste', handlePaste);
    window.removeEventListener('blur', handleWindowBlur);
  };

  const logProctoringEvent = useCallback(async (eventType: string, eventData: any = {}) => {
    const currentAttemptId = attemptIdRef.current;
    const currentExam = examRef.current;

    if (!currentAttemptId || !currentExam?.enable_proctoring) {
      console.log('[Proctoring] Skipping log - attemptId:', currentAttemptId, 'proctoring:', currentExam?.enable_proctoring);
      return;
    }

    console.log('[Proctoring] Logging event:', eventType, 'for attempt:', currentAttemptId);

    try {
      const { error } = await supabase.from('exam_proctoring_logs').insert({
        attempt_id: currentAttemptId,
        event_type: eventType,
        event_data: eventData
      });

      if (error) {
        console.error('[Proctoring] Failed to log event:', error);
      } else {
        console.log('[Proctoring] Event logged successfully:', eventType);
      }

      setProctoringWarnings(prev => prev + 1);
    } catch (error) {
      console.error('[Proctoring] Error logging proctoring event:', error);
    }
  }, []);

  const handleVisibilityChange = useCallback(() => {
    if (isCompletingExamRef.current) {
      console.log('[Proctoring] Visibility change during exam completion - ignoring');
      return;
    }
    if (document.hidden) {
      console.log('[Proctoring] Tab switch detected');
      logProctoringEvent('tab_switch', { timestamp: new Date().toISOString() });
      alert('Peringatan: Jangan berpindah tab! Aktivitas ini telah dicatat.');
    }
  }, [logProctoringEvent]);

  const handleFullscreenChange = useCallback(() => {
    const isCurrentlyFullscreen = !!document.fullscreenElement;
    setIsFullscreen(isCurrentlyFullscreen);

    if (isCompletingExamRef.current) {
      console.log('[Proctoring] Fullscreen change during exam completion - ignoring');
      return;
    }

    if (!isCurrentlyFullscreen && examRef.current?.require_fullscreen && !showInstructionsRef.current) {
      console.log('[Proctoring] Fullscreen exit detected');
      logProctoringEvent('fullscreen_exit', { timestamp: new Date().toISOString() });
      alert('Peringatan: Anda keluar dari mode fullscreen. Mohon kembali ke mode fullscreen.');
      requestFullscreen();
    }
  }, [logProctoringEvent]);

  const handleContextMenu = useCallback((e: Event) => {
    e.preventDefault();
    console.log('[Proctoring] Right-click detected');
    logProctoringEvent('right_click', { timestamp: new Date().toISOString() });
    alert('Peringatan: Right-click tidak diperbolehkan selama ujian! Aktivitas ini telah dicatat.');
  }, [logProctoringEvent]);

  const handleCopy = useCallback((e: Event) => {
    e.preventDefault();
    console.log('[Proctoring] Copy attempt detected');
    logProctoringEvent('copy_attempt', { timestamp: new Date().toISOString() });
    alert('Peringatan: Copy tidak diperbolehkan selama ujian! Aktivitas ini telah dicatat.');
  }, [logProctoringEvent]);

  const handlePaste = useCallback(() => {
    console.log('[Proctoring] Paste attempt detected');
    logProctoringEvent('paste_attempt', { timestamp: new Date().toISOString() });
    alert('Peringatan: Aktivitas paste terdeteksi! Aktivitas ini telah dicatat.');
  }, [logProctoringEvent]);

  const handleWindowBlur = useCallback(() => {
    if (isCompletingExamRef.current) {
      console.log('[Proctoring] Window blur during exam completion - ignoring');
      return;
    }
    console.log('[Proctoring] Window blur detected');
    logProctoringEvent('suspicious_activity', {
      type: 'window_blur',
      timestamp: new Date().toISOString()
    });
  }, [logProctoringEvent]);

  const requestFullscreen = () => {
    const elem = document.documentElement;
    if (elem.requestFullscreen) {
      elem.requestFullscreen().catch(err => {
        console.error('Error attempting fullscreen:', err);
      });
    }
  };

  const exitFullscreen = () => {
    if (document.exitFullscreen) {
      document.exitFullscreen();
    }
  };

  const scheduleDebouncedSave = () => {
    if (debounceSaveRef.current) clearTimeout(debounceSaveRef.current);
    debounceSaveRef.current = setTimeout(() => {
      autoSaveAnswers(true).catch(() => {});
    }, 1500);
  };

  const handleAnswerChange = (questionId: string, optionId?: string, essayText?: string) => {
    setAnswers((prev) => {
      const next = {
        ...prev,
        [questionId]: {
          question_id: questionId,
          selected_option_id: optionId,
          essay_answer: essayText,
          is_flagged: prev[questionId]?.is_flagged || false,
        },
      };
      answersRef.current = next;
      return next;
    });
    scheduleDebouncedSave();
  };

  const handleToggleFlag = (questionId: string) => {
    setAnswers((prev) => {
      const next = {
        ...prev,
        [questionId]: {
          ...prev[questionId],
          question_id: questionId,
          is_flagged: !prev[questionId]?.is_flagged,
        },
      };
      answersRef.current = next;
      return next;
    });
    scheduleDebouncedSave();
  };

  const formatTime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  };

  const getTimeColor = () => {
    if (timeRemaining <= 300) return 'text-red-600';
    if (timeRemaining <= 600) return 'text-amber-600';
    return 'text-slate-700';
  };

  const handleCancelExam = () => {
    console.log('[Proctoring] Disabling listeners before cancel confirm dialog');
    isCompletingExamRef.current = true;
    removeProctoringListeners();

    if (!confirm('Yakin ingin keluar? Progres Anda akan tersimpan.')) {
      console.log('[Proctoring] User cancelled exit, re-enabling listeners');
      isCompletingExamRef.current = false;
      setupProctoringListeners();
      if (exam?.require_fullscreen) {
        requestFullscreen();
      }
      return;
    }

    if (timerRef.current) clearInterval(timerRef.current);
    if (autoSaveRef.current) clearInterval(autoSaveRef.current);

    if (attemptId) {
      autoSaveAnswers().then(() => {
        exitFullscreen();
        onCancel();
      });
    } else {
      exitFullscreen();
      onCancel();
    }
  };

  if (loading) {
    return (
      <div className="fixed inset-0 bg-slate-900 flex items-center justify-center z-50">
        <div className="bg-white rounded-xl p-8">
          <div className="text-center">
            <div className="animate-spin h-8 w-8 border-4 border-blue-600 border-t-transparent rounded-full mx-auto mb-4"></div>
            <p className="text-slate-700">Memuat ujian...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!exam || questions.length === 0) {
    return (
      <div className="fixed inset-0 bg-slate-900 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-xl p-8 max-w-md">
          <AlertCircle className="h-12 w-12 text-red-600 mx-auto mb-4" />
          <h3 className="text-xl font-bold text-center mb-2">Ujian Tidak Tersedia</h3>
          <p className="text-slate-600 text-center mb-6">
            Maaf, ujian tidak dapat dimuat. Silakan hubungi admin.
          </p>
          <button
            onClick={onCancel}
            className="w-full px-4 py-2 bg-slate-600 text-white rounded-lg hover:bg-slate-700"
          >
            Kembali
          </button>
        </div>
      </div>
    );
  }

  if (showInstructions) {
    return (
      <div className="fixed inset-0 bg-slate-900 flex items-center justify-center z-50 p-4 overflow-y-auto">
        <div className="bg-white rounded-xl max-w-3xl w-full my-auto">
          <div className="p-4 sm:p-6 border-b border-slate-200">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-800">{exam.title}</h2>
          </div>

          <div className="p-4 sm:p-6 space-y-5">
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <h3 className="font-semibold text-blue-900 mb-2">Petunjuk Ujian</h3>
              <div className="text-sm text-blue-800 whitespace-pre-wrap">{exam.instructions}</div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div className="bg-slate-50 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-1">
                  <Clock className="h-5 w-5 text-slate-600" />
                  <span className="font-semibold text-slate-700">Durasi</span>
                </div>
                <p className="text-2xl font-bold text-slate-800">{exam.duration_minutes} menit</p>
              </div>
              <div className="bg-slate-50 rounded-lg p-4">
                <div className="flex items-center gap-2 mb-1">
                  <CheckCircle className="h-5 w-5 text-slate-600" />
                  <span className="font-semibold text-slate-700">Jumlah Soal</span>
                </div>
                <p className="text-2xl font-bold text-slate-800">{questions.length}</p>
              </div>
            </div>

            {exam.enable_proctoring && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                <div className="flex items-start gap-3">
                  <AlertCircle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
                  <div className="text-sm text-amber-800">
                    <p className="font-semibold mb-2">Monitoring Aktif</p>
                    <ul className="list-disc list-inside space-y-1">
                      <li>Jangan berpindah tab atau window</li>
                      <li>Jangan keluar dari mode fullscreen</li>
                      <li>Jangan menggunakan right-click</li>
                      <li>Aktivitas mencurigakan akan dicatat</li>
                    </ul>
                  </div>
                </div>
              </div>
            )}

            {resumedAttempt && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm text-blue-800">
                <p className="font-semibold">Sesi Ujian Sebelumnya Ditemukan</p>
                <p className="mt-1">
                  Jawaban yang sebelumnya sudah Anda isi akan dipulihkan otomatis dan timer berjalan
                  mengikuti sisa waktu ({formatTime(timeRemaining)}).
                </p>
              </div>
            )}

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
              <h4 className="font-semibold text-slate-700 mb-2">Hal Penting:</h4>
              <ul className="text-sm text-slate-600 space-y-1 list-disc list-inside">
                <li>Pastikan koneksi internet stabil</li>
                <li>Jawaban otomatis tersimpan tiap kali Anda memilih atau mengubah jawaban</li>
                <li>Klik tombol SUBMIT setelah selesai mengerjakan</li>
                <li>Anda tidak dapat mengubah jawaban setelah submit</li>
              </ul>
            </div>
          </div>

          <div className="p-6 border-t border-slate-200 flex gap-3">
            <button
              onClick={handleCancelExam}
              className="flex-1 px-6 py-3 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Batal
            </button>
            <button
              onClick={startExam}
              className="flex-1 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-semibold"
            >
              {resumedAttempt ? 'Lanjutkan Ujian' : 'Mulai Ujian'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentQuestion = questions[currentQuestionIndex];
  const currentAnswer = answers[currentQuestion.id];
  const answeredCount = Object.keys(answers).filter(qid => {
    const q = questions.find(qu => qu.id === qid);
    const a = answers[qid];
    if (!q || !a) return false;
    if (q.question_type === 'essay') return isEssayAnswered(a.essay_answer);
    return a.selected_option_id;
  }).length;
  const flaggedCount = Object.values(answers).filter(a => a.is_flagged).length;

  const renderNavigatorContent = (onSelectQuestion?: () => void) => (
    <div className="space-y-6">
      <div>
        <h3 className="font-semibold text-slate-800 mb-3">Status Pengerjaan</h3>
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-emerald-50 rounded-lg p-3">
            <p className="text-xs text-emerald-700 mb-1">Terjawab</p>
            <p className="text-2xl font-bold text-emerald-700">{answeredCount}</p>
          </div>
          <div className="bg-amber-50 rounded-lg p-3">
            <p className="text-xs text-amber-700 mb-1">Ditandai</p>
            <p className="text-2xl font-bold text-amber-700">{flaggedCount}</p>
          </div>
        </div>
      </div>

      <div>
        <h3 className="font-semibold text-slate-800 mb-3">Navigasi Soal</h3>
        <div className="grid grid-cols-5 gap-2">
          {questions.map((q, index) => {
            const answer = answers[q.id];
            const isAnswered = q.question_type === 'essay'
              ? isEssayAnswered(answer?.essay_answer)
              : answer?.selected_option_id;
            const isFlagged = answer?.is_flagged;

            return (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  setCurrentQuestionIndex(index);
                  onSelectQuestion?.();
                }}
                className={`aspect-square rounded-lg font-semibold text-sm transition-all relative ${
                  currentQuestionIndex === index
                    ? 'bg-blue-600 text-white ring-2 ring-blue-300'
                    : isAnswered
                    ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {index + 1}
                {isFlagged && (
                  <Flag
                    className="absolute -top-1 -right-1 h-3 w-3 text-amber-600"
                    fill="currentColor"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="pt-4 border-t border-slate-200">
        <button
          type="button"
          onClick={() => {
            onSelectQuestion?.();
            handleSubmitExam(false);
          }}
          disabled={submitting}
          className="w-full px-4 py-3 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2 font-semibold"
        >
          <Send className="h-5 w-5" />
          {submitting ? 'Mengirim...' : 'Submit Ujian'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 bg-slate-100 z-50 flex flex-col">
      <RichContentStyles />
      <div className="bg-white border-b border-slate-200 px-3 sm:px-6 py-3 sm:py-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 sm:gap-4 min-w-0">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-800 truncate max-w-[160px] sm:max-w-md">
              {exam.title}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Soal {currentQuestionIndex + 1} dari {questions.length}
            </p>
          </div>
          {exam.enable_proctoring && proctoringWarnings > 0 && (
            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 bg-amber-100 text-amber-700 rounded-full text-xs sm:text-sm whitespace-nowrap">
              <AlertCircle className="h-4 w-4" />
              <span>{proctoringWarnings} peringatan</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-4 flex-shrink-0">
          {saveStatus !== 'idle' && (
            <span
              className={`hidden md:inline-block text-xs font-medium ${
                saveStatus === 'saving'
                  ? 'text-blue-600'
                  : saveStatus === 'saved'
                    ? 'text-emerald-600'
                    : 'text-red-600'
              }`}
            >
              {saveStatus === 'saving'
                ? 'Menyimpan...'
                : saveStatus === 'saved'
                  ? 'Tersimpan otomatis'
                  : 'Gagal menyimpan'}
            </span>
          )}
          <div className={`flex items-center gap-1.5 font-mono text-sm sm:text-lg font-bold tabular-nums ${getTimeColor()}`}>
            <Clock className="h-4 w-4 sm:h-5 sm:w-5" />
            {formatTime(timeRemaining)}
          </div>
          <button
            type="button"
            onClick={() => setShowMobileNav(true)}
            className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-lg text-xs font-medium"
            title="Navigasi Soal"
          >
            <LayoutGrid className="h-4 w-4" />
            <span>{answeredCount}/{questions.length}</span>
          </button>
          <button
            type="button"
            onClick={() => requestFullscreen()}
            className="hidden sm:inline-flex p-2 text-slate-600 hover:bg-slate-100 rounded-lg"
            title="Fullscreen"
          >
            <Maximize className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={handleCancelExam}
            className="p-2 text-slate-600 hover:bg-slate-100 rounded-lg"
            title="Keluar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        <div className="flex-1 overflow-y-auto p-3 sm:p-6">
          <div className="max-w-4xl mx-auto">
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 sm:p-8">
              <div className="flex items-start justify-between gap-2 mb-4 sm:mb-6">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-4">
                    <span className="px-2.5 py-1 bg-blue-100 text-blue-700 rounded-full text-xs sm:text-sm font-medium">
                      Soal #{currentQuestionIndex + 1}
                    </span>
                    <span className="px-2.5 py-1 bg-emerald-100 text-emerald-700 rounded-full text-xs sm:text-sm font-medium">
                      {currentQuestion.points} poin
                    </span>
                    <span className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-full text-xs sm:text-sm font-medium">
                      {currentQuestion.question_type === 'multiple_choice' && 'Pilihan Ganda'}
                      {currentQuestion.question_type === 'true_false' && 'Benar/Salah'}
                      {currentQuestion.question_type === 'essay' && 'Essay'}
                    </span>
                  </div>
                  <div className="text-base sm:text-lg text-slate-800 leading-relaxed break-words">
                    <RichContentRenderer content={currentQuestion.question_text} />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleFlag(currentQuestion.id)}
                  className={`p-2 rounded-lg transition-colors flex-shrink-0 ${
                    currentAnswer?.is_flagged
                      ? 'bg-amber-100 text-amber-700'
                      : 'text-slate-400 hover:bg-slate-100'
                  }`}
                  title="Tandai untuk review"
                >
                  <Flag className="h-5 w-5" fill={currentAnswer?.is_flagged ? 'currentColor' : 'none'} />
                </button>
              </div>

              {currentQuestion.question_type === 'essay' ? (
                <div className="mt-6">
                  <RichTextEditor
                    value={currentAnswer?.essay_answer || ''}
                    onChange={(html) => handleAnswerChange(currentQuestion.id, undefined, html)}
                    placeholder="Tulis jawaban Anda di sini... Gunakan toolbar untuk memformat teks atau menambahkan gambar."
                    minHeight="250px"
                  />
                  <p className="text-sm text-slate-500 mt-2">
                    Gunakan toolbar di atas untuk memformat jawaban Anda
                  </p>
                </div>
              ) : (
                <div className="mt-6 space-y-3">
                  {options[currentQuestion.id]?.map((option, index) => (
                    <label
                      key={option.id}
                      className={`flex items-start gap-3 p-3 sm:p-4 border-2 rounded-lg cursor-pointer transition-all ${
                        currentAnswer?.selected_option_id === option.id
                          ? 'border-blue-500 bg-blue-50'
                          : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`question-${currentQuestion.id}`}
                        checked={currentAnswer?.selected_option_id === option.id}
                        onChange={() => handleAnswerChange(currentQuestion.id, option.id)}
                        className="mt-1 text-blue-600"
                      />
                      <div className="flex-1 min-w-0 break-words">
                        <span className="font-mono text-sm text-slate-600 mr-2">
                          {String.fromCharCode(65 + index)}.
                        </span>
                        <span className="text-slate-800">
                          <RichContentRenderer content={option.option_text} inline />
                        </span>
                      </div>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 mt-4 sm:mt-6">
              <button
                type="button"
                onClick={() => setCurrentQuestionIndex(prev => Math.max(0, prev - 1))}
                disabled={currentQuestionIndex === 0}
                className="px-3.5 sm:px-6 py-2.5 sm:py-3 border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-30 disabled:cursor-not-allowed flex items-center gap-1.5 sm:gap-2 text-sm sm:text-base"
              >
                <ChevronLeft className="h-4 w-4 sm:h-5 sm:w-5" />
                Sebelumnya
              </button>

              {currentQuestionIndex === questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => handleSubmitExam(false)}
                  disabled={submitting}
                  className="px-4 sm:px-6 py-2.5 sm:py-3 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors disabled:opacity-50 flex items-center gap-1.5 sm:gap-2 font-semibold text-sm sm:text-base"
                >
                  <Send className="h-4 w-4 sm:h-5 sm:w-5" />
                  {submitting ? 'Mengirim...' : 'Submit Ujian'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setCurrentQuestionIndex(prev => Math.min(questions.length - 1, prev + 1))}
                  className="px-4 sm:px-6 py-2.5 sm:py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-1.5 sm:gap-2 text-sm sm:text-base"
                >
                  Selanjutnya
                  <ChevronRight className="h-4 w-4 sm:h-5 sm:w-5" />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="hidden lg:block w-80 bg-white border-l border-slate-200 overflow-y-auto p-6">
          {renderNavigatorContent()}
        </div>
      </div>

      {showMobileNav && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex justify-end bg-black/50 backdrop-blur-sm"
          onClick={() => setShowMobileNav(false)}
        >
          <div
            className="w-80 max-w-full bg-white h-full overflow-y-auto p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-200">
              <h3 className="font-bold text-slate-800">Daftar Soal</h3>
              <button
                type="button"
                onClick={() => setShowMobileNav(false)}
                className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
                aria-label="Tutup navigasi soal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavigatorContent(() => setShowMobileNav(false))}
          </div>
        </div>
      )}

      {showSubmitModal.open && (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 space-y-4 border border-slate-200">
            <h3 className="text-lg font-bold text-slate-900">Konfirmasi Submit Ujian</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              {showSubmitModal.unanswered > 0
                ? `Masih ada ${showSubmitModal.unanswered} soal yang belum dijawab. Apakah Anda yakin ingin mengumpulkan ujian sekarang?`
                : 'Semua soal sudah terjawab. Setelah dikumpulkan, jawaban tidak dapat diubah lagi.'}
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowSubmitModal({ open: false, unanswered: 0 })}
                disabled={submitting}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
              >
                Periksa Kembali
              </button>
              <button
                type="button"
                onClick={() => executeSubmitExam(false)}
                disabled={submitting}
                className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
              >
                {submitting ? 'Mengirim...' : 'Ya, Kumpulkan Ujian'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
