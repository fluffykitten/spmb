import { supabase } from './supabase';

export interface InterviewerProfile {
  id: string;
  full_name: string;
  email: string;
  specialization: string | null;
}

export interface InterviewerScheduleItem {
  request_id: string;
  applicant_id: string;
  request_status: string;
  proposed_date: string | null;
  proposed_time_start: string | null;
  proposed_time_end: string | null;
  proposed_type: 'online' | 'offline' | string | null;
  meeting_link: string | null;
  student_notes: string | null;
  admin_notes: string | null;
  registration_number: string | null;
  applicant_interview_status: string | null;
  candidate_name: string;
  origin_school: string;
  candidate_phone: string;
  interview_id: string | null;
  scoring_status: 'not_started' | 'draft' | 'in_progress' | 'completed';
  total_score: number;
  weighted_score: number;
  final_recommendation: string;
  scoring_updated_at: string | null;
}

export interface InterviewerPortalData {
  interviewer: InterviewerProfile;
  school_name: string;
  schedules: InterviewerScheduleItem[];
}

export interface InterviewCriteriaItem {
  id: string;
  name: string;
  description: string;
  weight: number;
  scoring_rubric: string;
  quick_tags?: string[];
  sort_order: number;
}

export interface InterviewQuestionItem {
  id: string;
  criteria_id: string;
  question_text: string;
  answer_guide: string;
  quick_tags?: string[];
  sort_order: number;
}

export interface InterviewerSessionData {
  interviewer: InterviewerProfile;
  school_name: string;
  request: {
    id: string;
    proposed_date: string | null;
    proposed_time_start: string | null;
    proposed_time_end: string | null;
    proposed_type: 'online' | 'offline' | string | null;
    meeting_link: string | null;
    student_notes: string | null;
    admin_notes: string | null;
    status: string;
  };
  interview: {
    id: string;
    applicant_id: string;
    candidate_name: string;
    candidate_registration_no: string;
    candidate_origin_school: string;
    candidate_birth_date: string | null;
    candidate_parent_name: string;
    status: 'draft' | 'in_progress' | 'completed';
    general_notes: string;
    final_recommendation: string;
    total_score: number;
    weighted_score: number;
    autosave_data: Record<string, any> | null;
    updated_at: string;
  };
  criteria: InterviewCriteriaItem[];
  questions: InterviewQuestionItem[];
  scores: Array<{
    criteria_id: string;
    score: number;
    notes: string;
  }>;
  notes: Array<{
    question_id: string | null;
    question_text: string;
    answer_text: string;
  }>;
}

export interface SaveInterviewerSessionPayload {
  candidate_name: string;
  general_notes: string;
  total_score: number;
  weighted_score: number;
  final_recommendation: string;
  autosave_data: Record<string, any>;
  scores: Array<{ criteria_id: string; score: number; notes: string }>;
  notes: Array<{ question_id: string | null; question_text: string; answer_text: string }>;
}

export function buildInterviewerPortalUrl(token: string): string {
  return `${window.location.origin}/interviewer/${token}`;
}

export function normalizePhoneForWaMe(phone?: string | null): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function buildInterviewerWhatsAppUrl(
  phone: string | null | undefined,
  interviewerName: string,
  portalUrl: string,
): string {
  const message =
    `Assalamu'alaikum / Salam Bapak/Ibu ${interviewerName},\n\n` +
    `Berikut adalah link Portal Pewawancara SPMB untuk melihat daftar jadwal siswa dan mengisi hasil wawancara (tanpa perlu login):\n` +
    `${portalUrl}\n\n` +
    `Mohon simpan link ini dengan baik. Terima kasih.`;

  const waDigits = normalizePhoneForWaMe(phone);
  const encoded = encodeURIComponent(message);
  return waDigits ? `https://wa.me/${waDigits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export async function fetchInterviewerPortalData(token: string): Promise<InterviewerPortalData> {
  const { data, error } = await supabase.rpc('get_interviewer_portal_data', {
    p_token: token,
  });

  if (error) {
    throw new Error(error.message || 'Gagal memuat daftar jadwal pewawancara');
  }
  return data as InterviewerPortalData;
}

export async function fetchInterviewerSession(
  token: string,
  requestId: string,
): Promise<InterviewerSessionData> {
  const { data, error } = await supabase.rpc('get_interviewer_session', {
    p_token: token,
    p_request_id: requestId,
  });

  if (error) {
    throw new Error(error.message || 'Gagal memuat sesi penilaian wawancara');
  }
  return data as InterviewerSessionData;
}

export async function saveInterviewerSession(
  token: string,
  requestId: string,
  payload: SaveInterviewerSessionPayload,
  finalize: boolean,
): Promise<{
  interview_id: string;
  status: string;
  total_score: number;
  weighted_score: number;
  final_recommendation: string;
  updated_at: string;
}> {
  const { data, error } = await supabase.rpc('save_interviewer_session', {
    p_token: token,
    p_request_id: requestId,
    p_payload: payload,
    p_finalize: finalize,
  });

  if (error) {
    throw new Error(error.message || 'Gagal menyimpan hasil wawancara');
  }
  return data;
}

export async function regenerateInterviewerToken(interviewerId: string): Promise<string> {
  const { data, error } = await supabase.rpc('regenerate_interviewer_token', {
    p_interviewer_id: interviewerId,
  });

  if (error) {
    throw new Error(error.message || 'Gagal membuat ulang link pewawancara');
  }
  return data as string;
}
