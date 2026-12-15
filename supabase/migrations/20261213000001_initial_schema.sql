-- ============================================================
-- SPMB Fresh Supabase Schema
-- ============================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Non-exposed schema for internal security helpers
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;

-- ============================================================
-- PROFILES (linked to auth.users)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('admin', 'student')),
  full_name TEXT,
  email TEXT,
  phone TEXT,
  phone_number TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id)
);

-- Automatically create a student profile when a new auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, role, full_name, email, phone, phone_number, is_active)
  VALUES (
    NEW.id,
    'student',
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    NEW.email,
    NULLIF(NEW.raw_user_meta_data->>'phone_number', ''),
    NULLIF(NEW.raw_user_meta_data->>'phone_number', ''),
    TRUE
  )
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- ============================================================
-- ACADEMIC YEARS
-- ============================================================
CREATE TABLE IF NOT EXISTS public.academic_years (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  code TEXT UNIQUE NOT NULL,
  start_date DATE,
  end_date DATE,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- REGISTRATION BATCHES
-- ============================================================
CREATE TABLE IF NOT EXISTS public.registration_batches (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  academic_year_id UUID REFERENCES public.academic_years(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT,
  start_date DATE,
  end_date DATE,
  entrance_fee_amount NUMERIC NOT NULL DEFAULT 0,
  administration_fee_amount NUMERIC NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- APPLICANTS
-- ============================================================
CREATE TABLE IF NOT EXISTS public.applicants (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  academic_year_id UUID REFERENCES public.academic_years(id) ON DELETE SET NULL,
  registration_batch_id UUID REFERENCES public.registration_batches(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  dynamic_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  registration_number TEXT UNIQUE,
  admin_comments TEXT,
  commented_by UUID,
  commented_at TIMESTAMPTZ,
  interview_status TEXT DEFAULT 'not_scheduled',
  interview_score NUMERIC,
  exam_status TEXT DEFAULT 'not_assigned',
  exam_score NUMERIC,
  final_score NUMERIC,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- PAYMENT RECORDS & HISTORY
-- ============================================================
CREATE TABLE IF NOT EXISTS public.payment_records (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  applicant_id UUID NOT NULL REFERENCES public.applicants(id) ON DELETE CASCADE,
  payment_type TEXT NOT NULL CHECK (payment_type IN ('entrance_fee', 'administration_fee')),
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'partial', 'paid', 'waived')),
  total_amount NUMERIC NOT NULL DEFAULT 0,
  paid_amount NUMERIC NOT NULL DEFAULT 0,
  payment_method TEXT CHECK (payment_method IN ('cash', 'transfer', 'other')),
  payment_notes TEXT,
  payment_date TIMESTAMPTZ,
  updated_by UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(applicant_id, payment_type)
);

CREATE TABLE IF NOT EXISTS public.payment_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  payment_record_id UUID NOT NULL REFERENCES public.payment_records(id) ON DELETE CASCADE,
  amount NUMERIC NOT NULL,
  payment_method TEXT NOT NULL,
  payment_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  notes TEXT,
  recorded_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- LETTER TEMPLATES, DOCUMENTS & COUNTERS
-- ============================================================
CREATE TABLE IF NOT EXISTS public.letter_templates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  html_content TEXT DEFAULT '',
  description TEXT,
  variables JSONB,
  template_type TEXT,
  letterhead_config JSONB,
  typography_config JSONB,
  letter_number_config JSONB,
  signature_config JSONB,
  layout_config JSONB,
  pdf_source_url TEXT,
  usage_count INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  access_rule TEXT,
  is_available_for_students BOOLEAN NOT NULL DEFAULT FALSE,
  template_format TEXT DEFAULT 'html',
  docx_template_url TEXT,
  docx_variables TEXT[],
  docx_layout_config JSONB,
  required_status TEXT[] DEFAULT ARRAY[]::TEXT[],
  is_self_service BOOLEAN NOT NULL DEFAULT FALSE,
  generation_limit INTEGER DEFAULT 3,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.letter_number_counters (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  template_id UUID NOT NULL REFERENCES public.letter_templates(id) ON DELETE CASCADE,
  year INTEGER NOT NULL,
  month INTEGER NOT NULL DEFAULT 0,
  current_counter INTEGER NOT NULL DEFAULT 0,
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(template_id, year, month)
);

CREATE TABLE IF NOT EXISTS public.generated_letters (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  applicant_id UUID NOT NULL REFERENCES public.applicants(id) ON DELETE CASCADE,
  template_id UUID NOT NULL REFERENCES public.letter_templates(id) ON DELETE CASCADE,
  letter_number TEXT,
  generated_by UUID,
  pdf_url TEXT,
  html_content TEXT,
  variables_data JSONB DEFAULT '{}'::jsonb,
  status TEXT DEFAULT 'finalized',
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  downloaded_at TIMESTAMPTZ,
  download_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.document_generations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  template_id UUID REFERENCES public.letter_templates(id) ON DELETE CASCADE,
  applicant_id UUID REFERENCES public.applicants(id) ON DELETE CASCADE,
  generated_by UUID,
  file_url TEXT,
  file_size INTEGER,
  generation_count INTEGER NOT NULL DEFAULT 0,
  download_count INTEGER NOT NULL DEFAULT 0,
  last_generated_at TIMESTAMPTZ,
  downloaded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(applicant_id, template_id)
);

CREATE TABLE IF NOT EXISTS public.applicant_documents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  description TEXT,
  file_path TEXT NOT NULL,
  file_url TEXT NOT NULL,
  access_rule TEXT NOT NULL DEFAULT 'always',
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  uploaded_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.document_downloads (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  document_id UUID NOT NULL REFERENCES public.applicant_documents(id) ON DELETE CASCADE,
  applicant_id UUID NOT NULL REFERENCES public.applicants(id) ON DELETE CASCADE,
  download_count INTEGER NOT NULL DEFAULT 1,
  downloaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(document_id, applicant_id)
);

CREATE TABLE IF NOT EXISTS public.letterhead_config (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  config_key TEXT UNIQUE NOT NULL DEFAULT 'global',
  letterhead_image_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- APP CONFIG, SLIDESHOW, FORM SCHEMAS, BACKUPS
-- ============================================================
CREATE TABLE IF NOT EXISTS public.app_config (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.slideshow_images (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title TEXT,
  description TEXT,
  image_url TEXT NOT NULL,
  order_index INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.form_schemas (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL DEFAULT 'application_form',
  fields JSONB NOT NULL DEFAULT '[]'::jsonb,
  version INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.database_backups (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  description TEXT,
  backup_type TEXT NOT NULL CHECK (backup_type IN ('full', 'selective')),
  tables_included TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  file_path TEXT,
  file_size BIGINT,
  gdrive_file_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- INTERVIEWS & INTERVIEWERS
-- ============================================================
CREATE TABLE IF NOT EXISTS public.interviewers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  specialization TEXT,
  email_notifications BOOLEAN NOT NULL DEFAULT TRUE,
  whatsapp_notifications BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  access_token TEXT UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
  access_token_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.interview_sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  academic_year_id UUID REFERENCES public.academic_years(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  interview_type TEXT NOT NULL CHECK (interview_type IN ('online', 'offline', 'hybrid')),
  location TEXT,
  meeting_link TEXT,
  date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  duration_minutes INTEGER DEFAULT 30,
  buffer_minutes INTEGER DEFAULT 5,
  max_participants INTEGER DEFAULT 1,
  status TEXT DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'completed', 'cancelled')),
  interviewer_id UUID REFERENCES public.interviewers(id) ON DELETE SET NULL,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.interview_slots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id UUID NOT NULL REFERENCES public.interview_sessions(id) ON DELETE CASCADE,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.interview_bookings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  applicant_id UUID NOT NULL REFERENCES public.applicants(id) ON DELETE CASCADE,
  session_id UUID NOT NULL REFERENCES public.interview_sessions(id) ON DELETE CASCADE,
  slot_id UUID NOT NULL REFERENCES public.interview_slots(id) ON DELETE CASCADE,
  preferred_type TEXT CHECK (preferred_type IN ('online', 'offline')),
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled', 'completed', 'no_show')),
  cancellation_reason TEXT,
  notes TEXT,
  confirmed_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.interview_evaluations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  booking_id UUID NOT NULL REFERENCES public.interview_bookings(id) ON DELETE CASCADE,
  interviewer_id UUID,
  score NUMERIC DEFAULT 0,
  evaluation_data JSONB DEFAULT '{}'::jsonb,
  notes TEXT,
  recommendation TEXT CHECK (recommendation IN ('highly_recommended', 'recommended', 'neutral', 'not_recommended')),
  completed_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.interview_criteria (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  description TEXT,
  max_score NUMERIC DEFAULT 100,
  weight NUMERIC DEFAULT 1,
  order_index INTEGER DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.interview_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  applicant_id UUID NOT NULL REFERENCES public.applicants(id) ON DELETE CASCADE,
  interviewer_id UUID REFERENCES public.interviewers(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending_review' CHECK (status IN ('pending', 'pending_review', 'revision_requested', 'approved', 'rejected', 'cancelled')),
  proposed_date DATE,
  proposed_time TIME,
  proposed_time_start TIME,
  proposed_time_end TIME,
  proposed_type TEXT DEFAULT 'offline',
  student_notes TEXT,
  admin_notes TEXT,
  meeting_link TEXT,
  revision_requested_notes TEXT,
  rejection_reason TEXT,
  approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  rejected_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  rejected_at TIMESTAMPTZ,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- WAWANCARA SCORING SYSTEM
-- ============================================================
CREATE TABLE IF NOT EXISTS public.wawancara_criteria (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  weight INTEGER NOT NULL DEFAULT 5 CHECK (weight >= 1 AND weight <= 10),
  scoring_rubric TEXT NOT NULL DEFAULT '',
  quick_tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.wawancara_question_bank (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  criteria_id UUID NOT NULL REFERENCES public.wawancara_criteria(id) ON DELETE CASCADE,
  question_text TEXT NOT NULL,
  answer_guide TEXT NOT NULL DEFAULT '',
  ai_rubric TEXT NOT NULL DEFAULT '',
  scoring_rubric TEXT NOT NULL DEFAULT '',
  quick_tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.wawancara_interviews (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  applicant_id UUID REFERENCES public.applicants(id) ON DELETE SET NULL,
  interviewer_id UUID REFERENCES public.profiles(user_id) ON DELETE SET NULL,
  academic_year_id UUID REFERENCES public.academic_years(id) ON DELETE SET NULL,
  candidate_name TEXT NOT NULL DEFAULT '',
  candidate_registration_no TEXT NOT NULL DEFAULT '',
  candidate_origin_school TEXT NOT NULL DEFAULT '',
  candidate_birth_date DATE,
  candidate_parent_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'in_progress', 'completed')),
  general_notes TEXT NOT NULL DEFAULT '',
  final_recommendation TEXT NOT NULL DEFAULT '',
  total_score NUMERIC(4,2) DEFAULT 0,
  weighted_score NUMERIC(4,2) DEFAULT 0,
  autosave_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.wawancara_scores (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  interview_id UUID NOT NULL REFERENCES public.wawancara_interviews(id) ON DELETE CASCADE,
  criteria_id UUID NOT NULL REFERENCES public.wawancara_criteria(id) ON DELETE CASCADE,
  score INTEGER NOT NULL DEFAULT 0 CHECK (score >= 0 AND score <= 5),
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(interview_id, criteria_id)
);

CREATE TABLE IF NOT EXISTS public.wawancara_notes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  interview_id UUID NOT NULL REFERENCES public.wawancara_interviews(id) ON DELETE CASCADE,
  question_id UUID REFERENCES public.wawancara_question_bank(id) ON DELETE SET NULL,
  question_text TEXT NOT NULL DEFAULT '',
  answer_text TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.wawancara_ai_analyses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  interview_id UUID NOT NULL REFERENCES public.wawancara_interviews(id) ON DELETE CASCADE,
  criteria_id UUID NOT NULL REFERENCES public.wawancara_criteria(id) ON DELETE CASCADE,
  question_id UUID REFERENCES public.wawancara_question_bank(id) ON DELETE SET NULL,
  analysis_type TEXT NOT NULL DEFAULT 'per_criteria',
  input_text TEXT NOT NULL DEFAULT '',
  suggested_score INTEGER NOT NULL DEFAULT 0,
  justification TEXT NOT NULL DEFAULT '',
  feedback TEXT NOT NULL DEFAULT '',
  model_used TEXT NOT NULL DEFAULT '',
  accepted BOOLEAN DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- EXAMS & TOKENS
-- ============================================================
CREATE TABLE IF NOT EXISTS public.exams (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  academic_year_id UUID REFERENCES public.academic_years(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  instructions TEXT NOT NULL DEFAULT '',
  duration_minutes INTEGER DEFAULT 60,
  passing_score NUMERIC DEFAULT 70,
  max_attempts INTEGER DEFAULT 1,
  randomize_questions BOOLEAN NOT NULL DEFAULT FALSE,
  randomize_options BOOLEAN NOT NULL DEFAULT FALSE,
  show_results_immediately BOOLEAN NOT NULL DEFAULT TRUE,
  show_correct_answers BOOLEAN NOT NULL DEFAULT FALSE,
  enable_proctoring BOOLEAN NOT NULL DEFAULT FALSE,
  require_fullscreen BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  start_date TIMESTAMPTZ,
  end_date TIMESTAMPTZ,
  target_audience TEXT DEFAULT 'all' CHECK (target_audience IN ('all', 'specific', 'by_status')),
  target_status TEXT[],
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.exam_questions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  question_type TEXT NOT NULL CHECK (question_type IN ('multiple_choice', 'true_false', 'essay')),
  question_text TEXT NOT NULL,
  question_image TEXT,
  points NUMERIC DEFAULT 1,
  order_index INTEGER DEFAULT 0,
  explanation TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.exam_question_options (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  question_id UUID NOT NULL REFERENCES public.exam_questions(id) ON DELETE CASCADE,
  option_text TEXT NOT NULL,
  option_image TEXT,
  is_correct BOOLEAN NOT NULL DEFAULT FALSE,
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.exam_tokens (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  token_code TEXT NOT NULL UNIQUE,
  token_type TEXT DEFAULT 'single_use' CHECK (token_type IN ('single_use', 'multi_use', 'time_limited', 'unlimited')),
  batch_name TEXT,
  max_uses INTEGER DEFAULT 1,
  current_uses INTEGER NOT NULL DEFAULT 0,
  allowed_attempts INTEGER NOT NULL DEFAULT 1,
  assigned_to UUID REFERENCES public.applicants(id) ON DELETE SET NULL,
  assigned_by UUID,
  valid_from TIMESTAMPTZ DEFAULT NOW(),
  valid_until TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.exam_attempts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  applicant_id UUID NOT NULL REFERENCES public.applicants(id) ON DELETE CASCADE,
  token_id UUID REFERENCES public.exam_tokens(id) ON DELETE SET NULL,
  attempt_number INTEGER DEFAULT 1,
  status TEXT DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'abandoned', 'expired')),
  started_at TIMESTAMPTZ DEFAULT NOW(),
  submitted_at TIMESTAMPTZ,
  time_remaining_seconds INTEGER,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.exam_answers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  attempt_id UUID NOT NULL REFERENCES public.exam_attempts(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.exam_questions(id) ON DELETE CASCADE,
  selected_option_id UUID,
  essay_answer TEXT,
  is_correct BOOLEAN,
  points_earned NUMERIC,
  is_flagged BOOLEAN NOT NULL DEFAULT FALSE,
  answered_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(attempt_id, question_id)
);

CREATE TABLE IF NOT EXISTS public.exam_results (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  attempt_id UUID NOT NULL UNIQUE REFERENCES public.exam_attempts(id) ON DELETE CASCADE,
  total_points NUMERIC DEFAULT 0,
  max_points NUMERIC DEFAULT 0,
  percentage NUMERIC DEFAULT 0,
  passed BOOLEAN NOT NULL DEFAULT FALSE,
  auto_graded_points NUMERIC DEFAULT 0,
  manual_graded_points NUMERIC DEFAULT 0,
  grading_status TEXT DEFAULT 'pending' CHECK (grading_status IN ('pending', 'partial', 'completed')),
  graded_by UUID,
  graded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.exam_proctoring_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  attempt_id UUID NOT NULL REFERENCES public.exam_attempts(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  event_data JSONB DEFAULT '{}'::jsonb,
  timestamp TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.exam_token_redemptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  token_id UUID NOT NULL REFERENCES public.exam_tokens(id) ON DELETE CASCADE,
  applicant_id UUID NOT NULL REFERENCES public.applicants(id) ON DELETE CASCADE,
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(token_id, applicant_id)
);

CREATE TABLE IF NOT EXISTS public.exam_token_usage (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  token_id UUID NOT NULL REFERENCES public.exam_tokens(id) ON DELETE CASCADE,
  applicant_id UUID REFERENCES public.applicants(id) ON DELETE SET NULL,
  used_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  success BOOLEAN NOT NULL DEFAULT TRUE,
  failure_reason TEXT,
  ip_address TEXT,
  user_agent TEXT,
  device_fingerprint TEXT
);

-- ============================================================
-- LOGS & NOTIFICATION TEMPLATES
-- ============================================================
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID,
  action TEXT NOT NULL,
  target_user_id UUID,
  details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.whatsapp_templates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  template_key TEXT UNIQUE NOT NULL,
  template_name TEXT NOT NULL,
  description TEXT,
  message_body TEXT NOT NULL,
  variables JSONB DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.whatsapp_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  recipient_phone TEXT NOT NULL,
  recipient_name TEXT,
  message_type TEXT NOT NULL,
  message_body TEXT NOT NULL,
  status TEXT NOT NULL,
  error_message TEXT,
  applicant_id UUID REFERENCES public.applicants(id) ON DELETE SET NULL,
  interview_request_id UUID REFERENCES public.interview_requests(id) ON DELETE SET NULL,
  recipient_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  sent_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  sent_at TIMESTAMPTZ,
  retry_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.whatsapp_notification_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  applicant_id UUID REFERENCES public.applicants(id) ON DELETE SET NULL,
  recipient_number TEXT,
  message_content TEXT,
  template_name TEXT,
  status TEXT DEFAULT 'pending',
  sent_at TIMESTAMPTZ,
  error_message TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.email_templates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  template_key VARCHAR(100) UNIQUE NOT NULL,
  name VARCHAR(255) NOT NULL,
  subject VARCHAR(255) NOT NULL,
  html_body TEXT NOT NULL,
  text_body TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.email_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  recipient_email VARCHAR(255) NOT NULL,
  recipient_type VARCHAR(50),
  email_type VARCHAR(100),
  subject VARCHAR(255),
  status VARCHAR(50) DEFAULT 'pending',
  error_message TEXT,
  interview_request_id UUID REFERENCES public.interview_requests(id) ON DELETE SET NULL,
  sent_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================
-- INDEXES
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON public.profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_applicants_user_id ON public.applicants(user_id);
CREATE INDEX IF NOT EXISTS idx_applicants_status ON public.applicants(status);
CREATE INDEX IF NOT EXISTS idx_applicants_batch ON public.applicants(registration_batch_id);
CREATE INDEX IF NOT EXISTS idx_applicants_year ON public.applicants(academic_year_id);
CREATE INDEX IF NOT EXISTS idx_registration_batches_year ON public.registration_batches(academic_year_id);
CREATE INDEX IF NOT EXISTS idx_payment_records_applicant ON public.payment_records(applicant_id);
CREATE INDEX IF NOT EXISTS idx_payment_history_record ON public.payment_history(payment_record_id);
CREATE INDEX IF NOT EXISTS idx_exams_year ON public.exams(academic_year_id);
CREATE INDEX IF NOT EXISTS idx_exam_questions_exam ON public.exam_questions(exam_id);
CREATE INDEX IF NOT EXISTS idx_exam_options_question ON public.exam_question_options(question_id);
CREATE INDEX IF NOT EXISTS idx_exam_attempts_exam ON public.exam_attempts(exam_id);
CREATE INDEX IF NOT EXISTS idx_exam_attempts_applicant ON public.exam_attempts(applicant_id);
CREATE INDEX IF NOT EXISTS idx_exam_answers_attempt ON public.exam_answers(attempt_id);
CREATE INDEX IF NOT EXISTS idx_exam_tokens_code ON public.exam_tokens(token_code);
CREATE INDEX IF NOT EXISTS idx_exam_tokens_exam ON public.exam_tokens(exam_id);
CREATE INDEX IF NOT EXISTS idx_exam_token_redemptions_applicant ON public.exam_token_redemptions(applicant_id);
CREATE INDEX IF NOT EXISTS idx_interview_sessions_year ON public.interview_sessions(academic_year_id);
CREATE INDEX IF NOT EXISTS idx_interview_bookings_applicant ON public.interview_bookings(applicant_id);
CREATE INDEX IF NOT EXISTS idx_interview_requests_applicant ON public.interview_requests(applicant_id);
CREATE INDEX IF NOT EXISTS idx_wawancara_interviews_status ON public.wawancara_interviews(status);
CREATE INDEX IF NOT EXISTS idx_wawancara_interviews_interviewer ON public.wawancara_interviews(interviewer_id);
CREATE INDEX IF NOT EXISTS idx_wawancara_interviews_applicant ON public.wawancara_interviews(applicant_id);
CREATE INDEX IF NOT EXISTS idx_wawancara_interviews_year ON public.wawancara_interviews(academic_year_id);
CREATE INDEX IF NOT EXISTS idx_wawancara_ai_interview ON public.wawancara_ai_analyses(interview_id);
CREATE INDEX IF NOT EXISTS idx_wawancara_ai_criteria ON public.wawancara_ai_analyses(criteria_id);
CREATE INDEX IF NOT EXISTS idx_document_generations_applicant ON public.document_generations(applicant_id);
CREATE INDEX IF NOT EXISTS idx_document_downloads_applicant ON public.document_downloads(applicant_id);

-- ============================================================
-- VIEWS (security_invoker = true so RLS of caller applies)
-- ============================================================
CREATE OR REPLACE VIEW public.user_monitoring_status
WITH (security_invoker = true) AS
SELECT
  p.id AS profile_id,
  p.user_id,
  p.full_name,
  p.email,
  COALESCE(p.phone, p.phone_number) AS phone_number,
  a.id AS applicant_id,
  a.registration_number,
  a.status AS form_status,
  a.admin_comments,
  a.created_at AS application_date,
  a.interview_status,
  a.interview_score,
  CASE
    WHEN a.exam_status IS NOT NULL AND a.exam_status <> 'not_assigned' THEN a.exam_status
    WHEN latest_exam.grading_status = 'completed' AND latest_exam.passed IS TRUE THEN 'completed'
    WHEN latest_exam.grading_status = 'completed' AND latest_exam.passed IS FALSE THEN 'failed'
    WHEN latest_exam.attempt_id IS NOT NULL THEN 'in_progress'
    ELSE 'not_assigned'
  END AS exam_status,
  COALESCE(a.exam_score, latest_exam.percentage) AS exam_score,
  latest_exam.percentage AS auto_exam_score,
  a.final_score,
  a.academic_year_id,
  COALESCE(doc_count.cnt, 0)::int AS documents_downloaded_count,
  COALESCE(doc_total.cnt, 0)::int AS total_documents_count,
  ir.status AS latest_interview_request_status,
  COALESCE(ea_count.cnt, 0)::int AS exam_attempts_count,
  pr_entrance.payment_status AS entrance_fee_status,
  pr_entrance.paid_amount AS entrance_fee_paid,
  pr_entrance.total_amount AS entrance_fee_total,
  pr_admin.payment_status AS administration_fee_status,
  pr_admin.paid_amount AS administration_fee_paid,
  pr_admin.total_amount AS administration_fee_total
FROM public.profiles p
LEFT JOIN public.applicants a ON a.user_id = p.user_id
LEFT JOIN LATERAL (
  SELECT
    ea.id AS attempt_id,
    er.grading_status,
    er.passed,
    er.percentage
  FROM public.exam_attempts ea
  LEFT JOIN public.exam_results er ON er.attempt_id = ea.id
  WHERE ea.applicant_id = a.id
  ORDER BY COALESCE(ea.submitted_at, ea.started_at, ea.created_at) DESC
  LIMIT 1
) latest_exam ON TRUE
LEFT JOIN LATERAL (
  SELECT COUNT(*)::int AS cnt
  FROM public.document_generations dg
  WHERE dg.applicant_id = a.id
) doc_count ON TRUE
LEFT JOIN LATERAL (
  SELECT COUNT(*)::int AS cnt
  FROM public.letter_templates lt
  WHERE lt.is_active = TRUE
    AND (lt.is_available_for_students = TRUE OR lt.is_self_service = TRUE)
) doc_total ON TRUE
LEFT JOIN LATERAL (
  SELECT ir2.status
  FROM public.interview_requests ir2
  WHERE ir2.applicant_id = a.id
  ORDER BY ir2.created_at DESC
  LIMIT 1
) ir ON TRUE
LEFT JOIN LATERAL (
  SELECT COUNT(*)::int AS cnt
  FROM public.exam_attempts ea
  WHERE ea.applicant_id = a.id
) ea_count ON TRUE
LEFT JOIN public.payment_records pr_entrance
  ON pr_entrance.applicant_id = a.id AND pr_entrance.payment_type = 'entrance_fee'
LEFT JOIN public.payment_records pr_admin
  ON pr_admin.applicant_id = a.id AND pr_admin.payment_type = 'administration_fee'
WHERE p.role = 'student';
