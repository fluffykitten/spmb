-- ============================================================
-- SPMB RLS Policies & RPC Functions
-- ============================================================

-- Security helper in non-exposed private schema
CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE user_id = (SELECT auth.uid())
      AND role = 'admin'
      AND is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION private.is_active_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE user_id = (SELECT auth.uid())
      AND is_active = TRUE
  );
$$;

-- ============================================================
-- ENABLE RLS ON ALL PUBLIC TABLES
-- ============================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_years ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registration_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.applicants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.letter_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.letter_number_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.generated_letters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_generations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.applicant_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_downloads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.letterhead_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.slideshow_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_schemas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.database_backups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interviewers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interview_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interview_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interview_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interview_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interview_criteria ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.interview_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wawancara_criteria ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wawancara_question_bank ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wawancara_interviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wawancara_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wawancara_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wawancara_ai_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_question_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_proctoring_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_token_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_token_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_notification_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_logs ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- PROFILES POLICIES
-- ============================================================
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id OR private.is_admin());

DROP POLICY IF EXISTS "profiles_update_own_safe" ON public.profiles;
CREATE POLICY "profiles_update_own_safe" ON public.profiles
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND role = (SELECT p.role FROM public.profiles p WHERE p.user_id = (SELECT auth.uid()))
    AND is_active = (SELECT p.is_active FROM public.profiles p WHERE p.user_id = (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "profiles_admin_all" ON public.profiles;
CREATE POLICY "profiles_admin_all" ON public.profiles
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

-- ============================================================
-- PUBLIC LANDING & SHARED READ POLICIES
-- ============================================================
DROP POLICY IF EXISTS "academic_years_public_read" ON public.academic_years;
CREATE POLICY "academic_years_public_read" ON public.academic_years
  FOR SELECT TO anon, authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "academic_years_admin_all" ON public.academic_years;
CREATE POLICY "academic_years_admin_all" ON public.academic_years
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "registration_batches_public_read" ON public.registration_batches;
CREATE POLICY "registration_batches_public_read" ON public.registration_batches
  FOR SELECT TO anon, authenticated
  USING (is_active = TRUE OR private.is_admin());

DROP POLICY IF EXISTS "registration_batches_admin_all" ON public.registration_batches;
CREATE POLICY "registration_batches_admin_all" ON public.registration_batches
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "slideshow_images_public_read" ON public.slideshow_images;
CREATE POLICY "slideshow_images_public_read" ON public.slideshow_images
  FOR SELECT TO anon, authenticated
  USING (is_active = TRUE OR private.is_admin());

DROP POLICY IF EXISTS "slideshow_images_admin_all" ON public.slideshow_images;
CREATE POLICY "slideshow_images_admin_all" ON public.slideshow_images
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

-- app_config: expose only safe non-secret keys to anon/students; admins see all
DROP POLICY IF EXISTS "app_config_public_read" ON public.app_config;
CREATE POLICY "app_config_public_read" ON public.app_config
  FOR SELECT TO anon, authenticated
  USING (
    key IN (
      'school_name', 'academic_year', 'school_logo', 'school_motto',
      'school_description', 'school_address', 'school_phone', 'school_email',
      'school_website', 'social_facebook', 'social_instagram', 'social_twitter',
      'show_statistics', 'stat_students', 'stat_teachers', 'stat_graduation',
      'whatsapp_contact', 'registration_open', 'registration_start', 'registration_end',
      'max_quota', 'registration_message', 'login_announcement', 'interview_location',
      'interview_start_hour', 'interview_end_hour', 'interview_min_days_notice',
      'interview_duration_options', 'ui_theme', 'ui_accent_color'
    )
    OR private.is_admin()
  );

DROP POLICY IF EXISTS "app_config_admin_all" ON public.app_config;
CREATE POLICY "app_config_admin_all" ON public.app_config
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

-- ============================================================
-- APPLICANTS & PAYMENTS
-- ============================================================
DROP POLICY IF EXISTS "applicants_own_select" ON public.applicants;
CREATE POLICY "applicants_own_select" ON public.applicants
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id OR private.is_admin());

DROP POLICY IF EXISTS "applicants_own_insert" ON public.applicants;
CREATE POLICY "applicants_own_insert" ON public.applicants
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id OR private.is_admin());

DROP POLICY IF EXISTS "applicants_own_update" ON public.applicants;
DROP POLICY IF EXISTS "applicants_student_update" ON public.applicants;
CREATE POLICY "applicants_student_update" ON public.applicants
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id AND status = 'draft')
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND status IN ('draft', 'submitted')
    AND interview_status IS NOT DISTINCT FROM (SELECT a.interview_status FROM public.applicants a WHERE a.id = id)
    AND interview_score IS NOT DISTINCT FROM (SELECT a.interview_score FROM public.applicants a WHERE a.id = id)
    AND exam_status IS NOT DISTINCT FROM (SELECT a.exam_status FROM public.applicants a WHERE a.id = id)
    AND exam_score IS NOT DISTINCT FROM (SELECT a.exam_score FROM public.applicants a WHERE a.id = id)
    AND final_score IS NOT DISTINCT FROM (SELECT a.final_score FROM public.applicants a WHERE a.id = id)
    AND admin_comments IS NOT DISTINCT FROM (SELECT a.admin_comments FROM public.applicants a WHERE a.id = id)
    AND registration_number IS NOT DISTINCT FROM (SELECT a.registration_number FROM public.applicants a WHERE a.id = id)
  );

DROP POLICY IF EXISTS "applicants_admin_update" ON public.applicants;
CREATE POLICY "applicants_admin_update" ON public.applicants
  FOR UPDATE TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "applicants_admin_delete" ON public.applicants;
CREATE POLICY "applicants_admin_delete" ON public.applicants
  FOR DELETE TO authenticated
  USING (private.is_admin());

DROP POLICY IF EXISTS "payment_records_own_select" ON public.payment_records;
CREATE POLICY "payment_records_own_select" ON public.payment_records
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.applicants a
      WHERE a.id = applicant_id AND a.user_id = (SELECT auth.uid())
    )
    OR private.is_admin()
  );

DROP POLICY IF EXISTS "payment_records_admin_all" ON public.payment_records;
CREATE POLICY "payment_records_admin_all" ON public.payment_records
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "payment_history_own_select" ON public.payment_history;
CREATE POLICY "payment_history_own_select" ON public.payment_history
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.payment_records pr
      JOIN public.applicants a ON a.id = pr.applicant_id
      WHERE pr.id = payment_record_id AND a.user_id = (SELECT auth.uid())
    )
    OR private.is_admin()
  );

DROP POLICY IF EXISTS "payment_history_admin_all" ON public.payment_history;
CREATE POLICY "payment_history_admin_all" ON public.payment_history
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

-- ============================================================
-- FORM SCHEMAS, TEMPLATES, DOCUMENTS, LETTERHEAD
-- ============================================================
DROP POLICY IF EXISTS "form_schemas_auth_read" ON public.form_schemas;
CREATE POLICY "form_schemas_auth_read" ON public.form_schemas
  FOR SELECT TO authenticated
  USING (is_active = TRUE OR private.is_admin());

DROP POLICY IF EXISTS "form_schemas_admin_all" ON public.form_schemas;
CREATE POLICY "form_schemas_admin_all" ON public.form_schemas
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "letter_templates_auth_read" ON public.letter_templates;
CREATE POLICY "letter_templates_auth_read" ON public.letter_templates
  FOR SELECT TO authenticated
  USING (is_active = TRUE OR private.is_admin());

DROP POLICY IF EXISTS "letter_templates_admin_all" ON public.letter_templates;
CREATE POLICY "letter_templates_admin_all" ON public.letter_templates
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "letter_number_counters_admin_all" ON public.letter_number_counters;
CREATE POLICY "letter_number_counters_admin_all" ON public.letter_number_counters
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "letterhead_config_auth_read" ON public.letterhead_config;
CREATE POLICY "letterhead_config_auth_read" ON public.letterhead_config
  FOR SELECT TO authenticated
  USING (is_active = TRUE OR private.is_admin());

DROP POLICY IF EXISTS "letterhead_config_admin_all" ON public.letterhead_config;
CREATE POLICY "letterhead_config_admin_all" ON public.letterhead_config
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "generated_letters_own_read" ON public.generated_letters;
CREATE POLICY "generated_letters_own_read" ON public.generated_letters
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.applicants a
      WHERE a.id = applicant_id AND a.user_id = (SELECT auth.uid())
    )
    OR private.is_admin()
  );

DROP POLICY IF EXISTS "generated_letters_admin_all" ON public.generated_letters;
CREATE POLICY "generated_letters_admin_all" ON public.generated_letters
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "document_generations_own_rw" ON public.document_generations;
DROP POLICY IF EXISTS "document_generations_own_select" ON public.document_generations;
CREATE POLICY "document_generations_own_select" ON public.document_generations
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.applicants a
      WHERE a.id = applicant_id AND a.user_id = (SELECT auth.uid())
    )
    OR private.is_admin()
  );

DROP POLICY IF EXISTS "document_generations_admin_all" ON public.document_generations;
CREATE POLICY "document_generations_admin_all" ON public.document_generations
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "applicant_documents_auth_read" ON public.applicant_documents;
CREATE POLICY "applicant_documents_auth_read" ON public.applicant_documents
  FOR SELECT TO authenticated
  USING (is_active = TRUE OR private.is_admin());

DROP POLICY IF EXISTS "applicant_documents_admin_all" ON public.applicant_documents;
CREATE POLICY "applicant_documents_admin_all" ON public.applicant_documents
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "document_downloads_own_rw" ON public.document_downloads;
CREATE POLICY "document_downloads_own_rw" ON public.document_downloads
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.applicants a
      WHERE a.id = applicant_id AND a.user_id = (SELECT auth.uid())
    )
    OR private.is_admin()
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.applicants a
      WHERE a.id = applicant_id AND a.user_id = (SELECT auth.uid())
    )
    OR private.is_admin()
  );

-- ============================================================
-- INTERVIEWS & WAWANCARA
-- ============================================================
DROP POLICY IF EXISTS "interview_requests_own_rw" ON public.interview_requests;
DROP POLICY IF EXISTS "interview_requests_own_select" ON public.interview_requests;
CREATE POLICY "interview_requests_own_select" ON public.interview_requests
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.applicants a
      WHERE a.id = applicant_id AND a.user_id = (SELECT auth.uid())
    )
    OR private.is_admin()
  );

DROP POLICY IF EXISTS "interview_requests_own_insert" ON public.interview_requests;
CREATE POLICY "interview_requests_own_insert" ON public.interview_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.applicants a
      WHERE a.id = applicant_id AND a.user_id = (SELECT auth.uid())
    )
    AND status = 'pending_review'
  );

DROP POLICY IF EXISTS "interview_requests_own_update" ON public.interview_requests;
CREATE POLICY "interview_requests_own_update" ON public.interview_requests
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.applicants a
      WHERE a.id = applicant_id AND a.user_id = (SELECT auth.uid())
    )
    AND status IN ('pending_review', 'revision_requested')
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.applicants a
      WHERE a.id = applicant_id AND a.user_id = (SELECT auth.uid())
    )
    AND status IN ('pending_review', 'cancelled')
  );

DROP POLICY IF EXISTS "interview_requests_admin_all" ON public.interview_requests;
CREATE POLICY "interview_requests_admin_all" ON public.interview_requests
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "interview_bookings_own_rw" ON public.interview_bookings;
CREATE POLICY "interview_bookings_own_rw" ON public.interview_bookings
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.applicants a
      WHERE a.id = applicant_id AND a.user_id = (SELECT auth.uid())
    )
    OR private.is_admin()
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.applicants a
      WHERE a.id = applicant_id AND a.user_id = (SELECT auth.uid())
    )
    OR private.is_admin()
  );

DROP POLICY IF EXISTS "interview_sessions_auth_read" ON public.interview_sessions;
CREATE POLICY "interview_sessions_auth_read" ON public.interview_sessions
  FOR SELECT TO authenticated
  USING (status = 'published' OR private.is_admin());

DROP POLICY IF EXISTS "interview_sessions_admin_all" ON public.interview_sessions;
CREATE POLICY "interview_sessions_admin_all" ON public.interview_sessions
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "interview_slots_auth_read" ON public.interview_slots;
CREATE POLICY "interview_slots_auth_read" ON public.interview_slots
  FOR SELECT TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "interview_slots_admin_all" ON public.interview_slots;
CREATE POLICY "interview_slots_admin_all" ON public.interview_slots
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "interviewers_admin_all" ON public.interviewers;
CREATE POLICY "interviewers_admin_all" ON public.interviewers
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "interview_evaluations_admin_all" ON public.interview_evaluations;
CREATE POLICY "interview_evaluations_admin_all" ON public.interview_evaluations
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "interview_criteria_admin_all" ON public.interview_criteria;
CREATE POLICY "interview_criteria_admin_all" ON public.interview_criteria
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "wawancara_criteria_admin_all" ON public.wawancara_criteria;
CREATE POLICY "wawancara_criteria_admin_all" ON public.wawancara_criteria
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "wawancara_question_bank_admin_all" ON public.wawancara_question_bank;
CREATE POLICY "wawancara_question_bank_admin_all" ON public.wawancara_question_bank
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "wawancara_interviews_admin_all" ON public.wawancara_interviews;
CREATE POLICY "wawancara_interviews_admin_all" ON public.wawancara_interviews
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "wawancara_scores_admin_all" ON public.wawancara_scores;
CREATE POLICY "wawancara_scores_admin_all" ON public.wawancara_scores
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "wawancara_notes_admin_all" ON public.wawancara_notes;
CREATE POLICY "wawancara_notes_admin_all" ON public.wawancara_notes
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "wawancara_ai_analyses_admin_all" ON public.wawancara_ai_analyses;
CREATE POLICY "wawancara_ai_analyses_admin_all" ON public.wawancara_ai_analyses
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

-- ============================================================
-- EXAMS & TOKENS
-- ============================================================
DROP POLICY IF EXISTS "exams_auth_read" ON public.exams;
CREATE POLICY "exams_auth_read" ON public.exams
  FOR SELECT TO authenticated
  USING (status = 'published' OR private.is_admin());

DROP POLICY IF EXISTS "exams_admin_all" ON public.exams;
CREATE POLICY "exams_admin_all" ON public.exams
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "exam_questions_auth_read" ON public.exam_questions;
CREATE POLICY "exam_questions_auth_read" ON public.exam_questions
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exams e
      WHERE e.id = exam_id AND e.status = 'published'
    )
    OR private.is_admin()
  );

DROP POLICY IF EXISTS "exam_questions_admin_all" ON public.exam_questions;
CREATE POLICY "exam_questions_admin_all" ON public.exam_questions
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "exam_question_options_auth_read" ON public.exam_question_options;

DROP POLICY IF EXISTS "exam_question_options_admin_all" ON public.exam_question_options;
CREATE POLICY "exam_question_options_admin_all" ON public.exam_question_options
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

-- Student-safe view omitting is_correct answer key for published exams
CREATE OR REPLACE VIEW public.exam_question_options_student AS
SELECT
  o.id,
  o.question_id,
  o.option_text,
  o.option_image,
  o.order_index,
  o.created_at
FROM public.exam_question_options o
JOIN public.exam_questions eq ON eq.id = o.question_id
JOIN public.exams e ON e.id = eq.exam_id
WHERE e.status = 'published';

REVOKE ALL ON public.exam_question_options_student FROM PUBLIC, anon;
GRANT SELECT ON public.exam_question_options_student TO authenticated;

DROP POLICY IF EXISTS "exam_attempts_own_rw" ON public.exam_attempts;
DROP POLICY IF EXISTS "exam_attempts_own_select" ON public.exam_attempts;
CREATE POLICY "exam_attempts_own_select" ON public.exam_attempts
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.applicants a
      WHERE a.id = applicant_id AND a.user_id = (SELECT auth.uid())
    )
    OR private.is_admin()
  );

DROP POLICY IF EXISTS "exam_attempts_own_insert" ON public.exam_attempts;
CREATE POLICY "exam_attempts_own_insert" ON public.exam_attempts
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.applicants a
      WHERE a.id = applicant_id AND a.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "exam_attempts_own_update" ON public.exam_attempts;
CREATE POLICY "exam_attempts_own_update" ON public.exam_attempts
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.applicants a
      WHERE a.id = applicant_id AND a.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.applicants a
      WHERE a.id = applicant_id AND a.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "exam_attempts_admin_all" ON public.exam_attempts;
CREATE POLICY "exam_attempts_admin_all" ON public.exam_attempts
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "exam_answers_own_rw" ON public.exam_answers;
DROP POLICY IF EXISTS "exam_answers_own_select" ON public.exam_answers;
CREATE POLICY "exam_answers_own_select" ON public.exam_answers
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exam_attempts ea
      JOIN public.applicants a ON a.id = ea.applicant_id
      WHERE ea.id = attempt_id AND a.user_id = (SELECT auth.uid())
    )
    OR private.is_admin()
  );

DROP POLICY IF EXISTS "exam_answers_own_insert" ON public.exam_answers;
CREATE POLICY "exam_answers_own_insert" ON public.exam_answers
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.exam_attempts ea
      JOIN public.applicants a ON a.id = ea.applicant_id
      WHERE ea.id = attempt_id AND a.user_id = (SELECT auth.uid()) AND ea.status = 'in_progress'
    )
    AND is_correct IS NULL
    AND points_earned IS NULL
  );

DROP POLICY IF EXISTS "exam_answers_own_update" ON public.exam_answers;
CREATE POLICY "exam_answers_own_update" ON public.exam_answers
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exam_attempts ea
      JOIN public.applicants a ON a.id = ea.applicant_id
      WHERE ea.id = attempt_id AND a.user_id = (SELECT auth.uid()) AND ea.status = 'in_progress'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.exam_attempts ea
      JOIN public.applicants a ON a.id = ea.applicant_id
      WHERE ea.id = attempt_id AND a.user_id = (SELECT auth.uid()) AND ea.status = 'in_progress'
    )
    AND is_correct IS NULL
    AND points_earned IS NULL
  );

DROP POLICY IF EXISTS "exam_answers_admin_all" ON public.exam_answers;
CREATE POLICY "exam_answers_admin_all" ON public.exam_answers
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "exam_results_own_read" ON public.exam_results;
CREATE POLICY "exam_results_own_read" ON public.exam_results
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exam_attempts ea
      JOIN public.applicants a ON a.id = ea.applicant_id
      WHERE ea.id = attempt_id AND a.user_id = (SELECT auth.uid())
    )
    OR private.is_admin()
  );

DROP POLICY IF EXISTS "exam_results_admin_all" ON public.exam_results;
CREATE POLICY "exam_results_admin_all" ON public.exam_results
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "exam_proctoring_logs_own_rw" ON public.exam_proctoring_logs;
DROP POLICY IF EXISTS "exam_proctoring_logs_own_select" ON public.exam_proctoring_logs;
CREATE POLICY "exam_proctoring_logs_own_select" ON public.exam_proctoring_logs
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.exam_attempts ea
      JOIN public.applicants a ON a.id = ea.applicant_id
      WHERE ea.id = attempt_id AND a.user_id = (SELECT auth.uid())
    )
    OR private.is_admin()
  );

DROP POLICY IF EXISTS "exam_proctoring_logs_own_insert" ON public.exam_proctoring_logs;
CREATE POLICY "exam_proctoring_logs_own_insert" ON public.exam_proctoring_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.exam_attempts ea
      JOIN public.applicants a ON a.id = ea.applicant_id
      WHERE ea.id = attempt_id AND a.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "exam_proctoring_logs_admin_all" ON public.exam_proctoring_logs;
CREATE POLICY "exam_proctoring_logs_admin_all" ON public.exam_proctoring_logs
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "exam_tokens_admin_all" ON public.exam_tokens;
CREATE POLICY "exam_tokens_admin_all" ON public.exam_tokens
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "exam_token_redemptions_own_read" ON public.exam_token_redemptions;
CREATE POLICY "exam_token_redemptions_own_read" ON public.exam_token_redemptions
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.applicants a
      WHERE a.id = applicant_id AND a.user_id = (SELECT auth.uid())
    )
    OR private.is_admin()
  );

DROP POLICY IF EXISTS "exam_token_redemptions_admin_all" ON public.exam_token_redemptions;
CREATE POLICY "exam_token_redemptions_admin_all" ON public.exam_token_redemptions
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "exam_token_usage_admin_all" ON public.exam_token_usage;
CREATE POLICY "exam_token_usage_admin_all" ON public.exam_token_usage
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

-- ============================================================
-- ADMIN-ONLY LOGS, TEMPLATES & BACKUPS
-- ============================================================
DROP POLICY IF EXISTS "database_backups_admin_all" ON public.database_backups;
CREATE POLICY "database_backups_admin_all" ON public.database_backups
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "audit_logs_admin_all" ON public.audit_logs;
CREATE POLICY "audit_logs_admin_all" ON public.audit_logs
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "whatsapp_templates_admin_all" ON public.whatsapp_templates;
CREATE POLICY "whatsapp_templates_admin_all" ON public.whatsapp_templates
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "whatsapp_logs_admin_all" ON public.whatsapp_logs;
CREATE POLICY "whatsapp_logs_admin_all" ON public.whatsapp_logs
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "whatsapp_notification_logs_admin_all" ON public.whatsapp_notification_logs;
CREATE POLICY "whatsapp_notification_logs_admin_all" ON public.whatsapp_notification_logs
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "email_templates_admin_all" ON public.email_templates;
CREATE POLICY "email_templates_admin_all" ON public.email_templates
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "email_logs_admin_all" ON public.email_logs;
CREATE POLICY "email_logs_admin_all" ON public.email_logs
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

-- ============================================================
-- RPC FUNCTIONS
-- ============================================================

-- 1. First-run setup check (anon + authenticated)
CREATE OR REPLACE FUNCTION public.check_setup_needed()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE role = 'admin'
  );
$$;
GRANT EXECUTE ON FUNCTION public.check_setup_needed() TO anon, authenticated;

-- 2. Concurrency-safe registration number generator
CREATE OR REPLACE FUNCTION public.generate_registration_number()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_academic_year TEXT;
  v_now TIMESTAMPTZ := NOW();
  v_year2 TEXT;
  v_month TEXT;
  v_day TEXT;
  v_prefix TEXT;
  v_max_seq INTEGER := 0;
  v_seq INTEGER;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- Serialize registration number generation across concurrent requests
  PERFORM pg_advisory_xact_lock(hashtext('generate_registration_number'));

  SELECT code INTO v_academic_year
  FROM public.academic_years
  WHERE is_active = TRUE
  LIMIT 1;

  v_year2 := LPAD((EXTRACT(YEAR FROM v_now)::INTEGER % 100)::TEXT, 2, '0');
  v_month := LPAD(EXTRACT(MONTH FROM v_now)::INTEGER::TEXT, 2, '0');
  v_day := LPAD(EXTRACT(DAY FROM v_now)::INTEGER::TEXT, 2, '0');

  IF v_academic_year IS NULL OR v_academic_year = '' THEN
    IF EXTRACT(MONTH FROM v_now) >= 7 THEN
      v_academic_year := v_year2 || LPAD(((EXTRACT(YEAR FROM v_now)::INTEGER % 100) + 1)::TEXT, 2, '0');
    ELSE
      v_academic_year := LPAD(((EXTRACT(YEAR FROM v_now)::INTEGER % 100) - 1)::TEXT, 2, '0') || v_year2;
    END IF;
  END IF;

  v_prefix := v_academic_year || v_year2 || v_month || v_day;

  SELECT COALESCE(MAX(
    CASE
      WHEN LENGTH(registration_number) >= 3 AND RIGHT(registration_number, 3) ~ '^[0-9]+$'
      THEN RIGHT(registration_number, 3)::INTEGER
      ELSE 0
    END
  ), 0)
  INTO v_max_seq
  FROM public.applicants
  WHERE registration_number LIKE v_academic_year || '%';

  v_seq := v_max_seq + 1;
  RETURN v_prefix || LPAD(v_seq::TEXT, 3, '0');
END;
$$;
GRANT EXECUTE ON FUNCTION public.generate_registration_number() TO authenticated;

-- 3. Atomic Academic Year Activation (Admin only)
CREATE OR REPLACE FUNCTION public.activate_academic_year(p_year_id UUID)
RETURNS public.academic_years
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_row public.academic_years;
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin access required';
  END IF;

  UPDATE public.academic_years SET is_active = FALSE, updated_at = NOW() WHERE is_active = TRUE;
  UPDATE public.academic_years SET is_active = TRUE, updated_at = NOW() WHERE id = p_year_id RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Academic year not found';
  END IF;

  RETURN v_row;
END;
$$;
GRANT EXECUTE ON FUNCTION public.activate_academic_year(UUID) TO authenticated;

-- 4. Admin: Get all profiles
CREATE OR REPLACE FUNCTION public.admin_get_all_profiles()
RETURNS TABLE (
  id UUID,
  user_id UUID,
  role TEXT,
  full_name TEXT,
  email TEXT,
  phone TEXT,
  phone_number TEXT,
  is_active BOOLEAN,
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin access required';
  END IF;

  RETURN QUERY
  SELECT
    p.user_id AS id,
    p.user_id,
    p.role,
    p.full_name,
    p.email,
    COALESCE(p.phone, p.phone_number) AS phone,
    COALESCE(p.phone, p.phone_number) AS phone_number,
    p.is_active,
    p.created_at,
    p.updated_at
  FROM public.profiles p
  ORDER BY p.created_at DESC;
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_get_all_profiles() TO authenticated;

-- 5. Admin: Update profile
CREATE OR REPLACE FUNCTION public.admin_update_profile(
  target_user_id UUID,
  new_role TEXT DEFAULT NULL,
  new_full_name TEXT DEFAULT NULL,
  new_email TEXT DEFAULT NULL,
  new_phone TEXT DEFAULT NULL,
  new_is_active BOOLEAN DEFAULT NULL
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_row public.profiles;
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin access required';
  END IF;

  IF target_user_id = (SELECT auth.uid()) THEN
    IF new_role IS NOT NULL AND new_role <> 'admin' THEN
      RAISE EXCEPTION 'Cannot change your own admin role';
    END IF;
    IF new_is_active IS NOT NULL AND new_is_active = FALSE THEN
      RAISE EXCEPTION 'Cannot deactivate your own account';
    END IF;
  END IF;

  UPDATE public.profiles
  SET
    role = COALESCE(new_role, role),
    full_name = COALESCE(new_full_name, full_name),
    email = COALESCE(new_email, email),
    phone = CASE WHEN new_phone IS NULL THEN phone ELSE NULLIF(TRIM(new_phone), '') END,
    phone_number = CASE WHEN new_phone IS NULL THEN phone_number ELSE NULLIF(TRIM(new_phone), '') END,
    is_active = COALESCE(new_is_active, is_active),
    updated_at = NOW()
  WHERE user_id = target_user_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  INSERT INTO public.audit_logs (user_id, action, target_user_id, details)
  VALUES (
    (SELECT auth.uid()),
    'profile_update',
    target_user_id,
    jsonb_build_object(
      'new_role', new_role,
      'new_full_name', new_full_name,
      'new_email', new_email,
      'new_phone', NULLIF(TRIM(new_phone), ''),
      'new_is_active', new_is_active
    )
  );

  RETURN v_row;
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_update_profile(UUID, TEXT, TEXT, TEXT, TEXT, BOOLEAN) TO authenticated;

-- 6. Admin: Payment history
CREATE OR REPLACE FUNCTION public.admin_get_payment_history(
  p_applicant_id UUID,
  p_payment_type TEXT DEFAULT NULL
)
RETURNS SETOF public.payment_history
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin access required';
  END IF;

  RETURN QUERY
  SELECT ph.*
  FROM public.payment_history ph
  JOIN public.payment_records pr ON pr.id = ph.payment_record_id
  WHERE pr.applicant_id = p_applicant_id
    AND (p_payment_type IS NULL OR pr.payment_type = p_payment_type)
  ORDER BY ph.created_at DESC;
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_get_payment_history(UUID, TEXT) TO authenticated;

-- 7. Admin: Update payment status
CREATE OR REPLACE FUNCTION public.admin_update_payment_status(
  p_applicant_id UUID,
  p_payment_type TEXT,
  p_new_status TEXT,
  p_amount_paid NUMERIC DEFAULT 0,
  p_method TEXT DEFAULT 'cash',
  p_payment_date TIMESTAMPTZ DEFAULT NOW(),
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_record_id UUID;
  v_admin_id UUID := (SELECT auth.uid());
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin access required';
  END IF;

  SELECT id INTO v_record_id
  FROM public.payment_records
  WHERE applicant_id = p_applicant_id AND payment_type = p_payment_type;

  IF v_record_id IS NULL THEN
    INSERT INTO public.payment_records (
      applicant_id, payment_type, payment_status, paid_amount,
      payment_method, payment_date, payment_notes, updated_by
    )
    VALUES (
      p_applicant_id, p_payment_type, p_new_status, COALESCE(p_amount_paid, 0),
      p_method, p_payment_date, p_notes, v_admin_id
    )
    RETURNING id INTO v_record_id;
  ELSE
    UPDATE public.payment_records
    SET
      payment_status = p_new_status,
      paid_amount = CASE
        WHEN COALESCE(p_amount_paid, 0) > 0 THEN paid_amount + p_amount_paid
        ELSE paid_amount
      END,
      payment_method = COALESCE(p_method, payment_method),
      payment_date = COALESCE(p_payment_date, payment_date),
      payment_notes = COALESCE(p_notes, payment_notes),
      updated_by = v_admin_id,
      updated_at = NOW()
    WHERE id = v_record_id;
  END IF;

  IF COALESCE(p_amount_paid, 0) > 0 THEN
    INSERT INTO public.payment_history (
      payment_record_id, amount, payment_method, payment_date, notes, recorded_by
    )
    VALUES (
      v_record_id, p_amount_paid, COALESCE(p_method, 'cash'),
      COALESCE(p_payment_date, NOW()), p_notes, v_admin_id
    );
  END IF;

  RETURN jsonb_build_object('success', TRUE, 'payment_record_id', v_record_id);
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_update_payment_status(UUID, TEXT, TEXT, NUMERIC, TEXT, TIMESTAMPTZ, TEXT) TO authenticated;

-- 8. Admin: Batch statistics
CREATE OR REPLACE FUNCTION public.admin_get_batch_statistics(p_batch_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_batch public.registration_batches;
  v_total INT;
  v_approved INT;
  v_submitted INT;
  v_draft INT;
  v_rejected INT;
  v_unassigned INT;
  v_with_payment INT;
  v_without_payment INT;
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin access required';
  END IF;

  SELECT * INTO v_batch FROM public.registration_batches WHERE id = p_batch_id;

  SELECT
    COUNT(*)::int,
    COUNT(*) FILTER (WHERE status = 'approved')::int,
    COUNT(*) FILTER (WHERE status = 'submitted')::int,
    COUNT(*) FILTER (WHERE status = 'draft')::int,
    COUNT(*) FILTER (WHERE status = 'rejected')::int
  INTO v_total, v_approved, v_submitted, v_draft, v_rejected
  FROM public.applicants
  WHERE registration_batch_id = p_batch_id;

  SELECT COUNT(*)::int INTO v_unassigned
  FROM public.applicants a
  WHERE a.registration_batch_id IS NULL
    AND (v_batch.academic_year_id IS NULL OR a.academic_year_id = v_batch.academic_year_id)
    AND (v_batch.start_date IS NULL OR a.created_at::date >= v_batch.start_date)
    AND (v_batch.end_date IS NULL OR a.created_at::date <= v_batch.end_date);

  SELECT
    COUNT(*) FILTER (
      WHERE (
        SELECT COUNT(DISTINCT pr.payment_type)
        FROM public.payment_records pr
        WHERE pr.applicant_id = a.id
          AND pr.payment_type IN ('entrance_fee', 'administration_fee')
      ) >= 2
    )::int,
    COUNT(*) FILTER (
      WHERE (
        SELECT COUNT(DISTINCT pr.payment_type)
        FROM public.payment_records pr
        WHERE pr.applicant_id = a.id
          AND pr.payment_type IN ('entrance_fee', 'administration_fee')
      ) < 2
    )::int
  INTO v_with_payment, v_without_payment
  FROM public.applicants a
  WHERE a.registration_batch_id = p_batch_id;

  RETURN jsonb_build_object(
    'total_applicants', v_total,
    'approved', v_approved,
    'submitted', v_submitted,
    'draft', v_draft,
    'rejected', v_rejected,
    'unassigned_in_date_range', v_unassigned,
    'with_payment_records', v_with_payment,
    'without_payment_records', v_without_payment
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_get_batch_statistics(UUID) TO authenticated;

-- 9. Admin: Backfill batch assignments
CREATE OR REPLACE FUNCTION public.admin_backfill_batch_assignments(p_batch_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_batch public.registration_batches;
  v_assigned INT := 0;
  v_already INT := 0;
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin access required';
  END IF;

  SELECT * INTO v_batch FROM public.registration_batches WHERE id = p_batch_id;
  IF v_batch.id IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Batch not found');
  END IF;

  SELECT COUNT(*)::int INTO v_already
  FROM public.applicants
  WHERE registration_batch_id = p_batch_id;

  UPDATE public.applicants a
  SET registration_batch_id = p_batch_id, updated_at = NOW()
  WHERE a.registration_batch_id IS NULL
    AND (v_batch.academic_year_id IS NULL OR a.academic_year_id = v_batch.academic_year_id)
    AND (v_batch.start_date IS NULL OR a.created_at::date >= v_batch.start_date)
    AND (v_batch.end_date IS NULL OR a.created_at::date <= v_batch.end_date);

  GET DIAGNOSTICS v_assigned = ROW_COUNT;

  RETURN jsonb_build_object(
    'success', TRUE,
    'batches_processed', jsonb_build_array(
      jsonb_build_object(
        'batch_id', p_batch_id,
        'batch_name', v_batch.name,
        'assigned', v_assigned,
        'already_assigned', v_already
      )
    )
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_backfill_batch_assignments(UUID) TO authenticated;

-- 10. Admin: Sync batch payments
CREATE OR REPLACE FUNCTION public.admin_sync_batch_payments(p_batch_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_batch public.registration_batches;
  v_app RECORD;
  v_init INT := 0;
  v_existing INT := 0;
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin access required';
  END IF;

  SELECT * INTO v_batch FROM public.registration_batches WHERE id = p_batch_id;
  IF v_batch.id IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Batch not found');
  END IF;

  FOR v_app IN
    SELECT id FROM public.applicants WHERE registration_batch_id = p_batch_id
  LOOP
    IF (
      SELECT COUNT(DISTINCT payment_type)
      FROM public.payment_records
      WHERE applicant_id = v_app.id
        AND payment_type IN ('entrance_fee', 'administration_fee')
    ) >= 2 THEN
      v_existing := v_existing + 1;
    ELSE
      INSERT INTO public.payment_records (applicant_id, payment_type, total_amount)
      VALUES
        (v_app.id, 'entrance_fee', COALESCE(v_batch.entrance_fee_amount, 0)),
        (v_app.id, 'administration_fee', COALESCE(v_batch.administration_fee_amount, 0))
      ON CONFLICT (applicant_id, payment_type) DO NOTHING;
      v_init := v_init + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'success', TRUE,
    'batch_name', v_batch.name,
    'initialized', v_init,
    'already_had_payment', v_existing
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_sync_batch_payments(UUID) TO authenticated;

-- 11. Check interview time conflict
CREATE OR REPLACE FUNCTION public.check_interview_time_conflict(
  p_interviewer_id UUID,
  p_proposed_date DATE,
  p_start_time TIME,
  p_end_time TIME,
  p_exclude_request_id UUID DEFAULT NULL
)
RETURNS TABLE (
  has_conflict BOOLEAN,
  conflicting_times TEXT[]
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_times TEXT[];
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT ARRAY_AGG(
    TO_CHAR(ir.proposed_time_start, 'HH24:MI') || ' - ' || TO_CHAR(ir.proposed_time_end, 'HH24:MI')
  )
  INTO v_times
  FROM public.interview_requests ir
  WHERE ir.interviewer_id = p_interviewer_id
    AND ir.proposed_date = p_proposed_date
    AND ir.status IN ('approved', 'pending_review')
    AND (p_exclude_request_id IS NULL OR ir.id != p_exclude_request_id)
    AND ir.proposed_time_start < p_end_time
    AND ir.proposed_time_end > p_start_time;

  RETURN QUERY SELECT (COALESCE(ARRAY_LENGTH(v_times, 1), 0) > 0), COALESCE(v_times, ARRAY[]::TEXT[]);
END;
$$;
GRANT EXECUTE ON FUNCTION public.check_interview_time_conflict(UUID, DATE, TIME, TIME, UUID) TO authenticated;

-- 12. Generate 5-char exam token code
CREATE OR REPLACE FUNCTION public.generate_exam_token_code()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_chars TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code TEXT := '';
  v_i INT;
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin access required';
  END IF;

  LOOP
    v_code := '';
    FOR v_i IN 1..5 LOOP
      v_code := v_code || SUBSTR(v_chars, 1 + FLOOR(RANDOM() * LENGTH(v_chars))::INT, 1);
    END LOOP;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.exam_tokens WHERE token_code = v_code);
  END LOOP;

  RETURN v_code;
END;
$$;
GRANT EXECUTE ON FUNCTION public.generate_exam_token_code() TO authenticated;

-- 13. Generate exam token batch (Admin only)
CREATE OR REPLACE FUNCTION public.generate_exam_token_batch(
  p_exam_id UUID,
  p_batch_name TEXT DEFAULT NULL,
  p_token_count INT DEFAULT 1,
  p_token_type TEXT DEFAULT 'single_use',
  p_max_uses INT DEFAULT 1,
  p_allowed_attempts INT DEFAULT 1,
  p_valid_from TIMESTAMPTZ DEFAULT NOW(),
  p_valid_until TIMESTAMPTZ DEFAULT NULL,
  p_created_by UUID DEFAULT NULL
)
RETURNS SETOF public.exam_tokens
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_i INT;
  v_code TEXT;
  v_row public.exam_tokens;
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin access required';
  END IF;

  FOR v_i IN 1..GREATEST(COALESCE(p_token_count, 1), 1) LOOP
    v_code := public.generate_exam_token_code();
    INSERT INTO public.exam_tokens (
      exam_id, token_code, token_type, batch_name, max_uses,
      allowed_attempts, valid_from, valid_until, created_by, assigned_by
    )
    VALUES (
      p_exam_id, v_code, COALESCE(p_token_type, 'single_use'), p_batch_name, p_max_uses,
      COALESCE(p_allowed_attempts, 1), COALESCE(p_valid_from, NOW()), p_valid_until,
      COALESCE(p_created_by, (SELECT auth.uid())), p_created_by
    )
    RETURNING * INTO v_row;
    RETURN NEXT v_row;
  END LOOP;
END;
$$;
GRANT EXECUTE ON FUNCTION public.generate_exam_token_batch(UUID, TEXT, INT, TEXT, INT, INT, TIMESTAMPTZ, TIMESTAMPTZ, UUID) TO authenticated;

-- 14. Redeem exam token
CREATE OR REPLACE FUNCTION public.redeem_exam_token(
  p_token_code TEXT,
  p_applicant_id UUID,
  p_ip_address TEXT DEFAULT NULL,
  p_user_agent TEXT DEFAULT NULL,
  p_device_fingerprint TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_token public.exam_tokens;
  v_uid UUID := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Authentication required');
  END IF;

  IF NOT (
    EXISTS (SELECT 1 FROM public.applicants WHERE id = p_applicant_id AND user_id = v_uid)
    OR private.is_admin()
  ) THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Unauthorized applicant');
  END IF;

  SELECT * INTO v_token
  FROM public.exam_tokens
  WHERE UPPER(token_code) = UPPER(TRIM(p_token_code)) AND is_active = TRUE
  FOR UPDATE;

  IF v_token.id IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Token tidak ditemukan atau tidak aktif');
  END IF;

  IF v_token.valid_from IS NOT NULL AND NOW() < v_token.valid_from THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Token belum berlaku');
  END IF;

  IF v_token.valid_until IS NOT NULL AND NOW() > v_token.valid_until THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Token sudah kedaluwarsa');
  END IF;

  IF v_token.assigned_to IS NOT NULL AND v_token.assigned_to != p_applicant_id THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Token ini khusus untuk pendaftar lain');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.exam_token_redemptions
    WHERE token_id = v_token.id AND applicant_id = p_applicant_id
  ) THEN
    RETURN jsonb_build_object('success', TRUE, 'exam_id', v_token.exam_id, 'already_redeemed', TRUE);
  END IF;

  IF v_token.max_uses IS NOT NULL AND v_token.current_uses >= v_token.max_uses THEN
    INSERT INTO public.exam_token_usage (token_id, applicant_id, success, failure_reason, ip_address, user_agent, device_fingerprint)
    VALUES (v_token.id, p_applicant_id, FALSE, 'Max uses reached', p_ip_address, p_user_agent, p_device_fingerprint);
    RETURN jsonb_build_object('success', FALSE, 'error', 'Token sudah mencapai batas penggunaan maksimal');
  END IF;

  INSERT INTO public.exam_token_redemptions (token_id, applicant_id)
  VALUES (v_token.id, p_applicant_id);

  UPDATE public.exam_tokens
  SET current_uses = current_uses + 1, updated_at = NOW()
  WHERE id = v_token.id;

  INSERT INTO public.exam_token_usage (token_id, applicant_id, success, ip_address, user_agent, device_fingerprint)
  VALUES (v_token.id, p_applicant_id, TRUE, p_ip_address, p_user_agent, p_device_fingerprint);

  RETURN jsonb_build_object('success', TRUE, 'exam_id', v_token.exam_id);
END;
$$;
GRANT EXECUTE ON FUNCTION public.redeem_exam_token(TEXT, UUID, TEXT, TEXT, TEXT) TO authenticated;

-- 15. Check exam token access
CREATE OR REPLACE FUNCTION public.check_exam_token_access(
  p_exam_id UUID,
  p_applicant_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_token_id UUID;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RETURN jsonb_build_object('has_access', FALSE, 'error', 'Authentication required');
  END IF;

  SELECT et.id INTO v_token_id
  FROM public.exam_token_redemptions etr
  JOIN public.exam_tokens et ON et.id = etr.token_id
  WHERE et.exam_id = p_exam_id
    AND etr.applicant_id = p_applicant_id
    AND et.is_active = TRUE
  ORDER BY etr.redeemed_at DESC
  LIMIT 1;

  IF v_token_id IS NULL THEN
    RETURN jsonb_build_object('has_access', FALSE, 'error', 'Anda belum memiliki akses token untuk ujian ini');
  END IF;

  RETURN jsonb_build_object('has_access', TRUE, 'token_id', v_token_id);
END;
$$;
GRANT EXECUTE ON FUNCTION public.check_exam_token_access(UUID, UUID) TO authenticated;

-- 16. Get activated exam IDs
CREATE OR REPLACE FUNCTION public.get_activated_exam_ids(p_applicant_id UUID)
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(ARRAY_AGG(DISTINCT et.exam_id), ARRAY[]::UUID[])
  FROM public.exam_token_redemptions etr
  JOIN public.exam_tokens et ON et.id = etr.token_id
  JOIN public.applicants a ON a.id = etr.applicant_id
  WHERE etr.applicant_id = p_applicant_id
    AND et.is_active = TRUE
    AND (a.user_id = (SELECT auth.uid()) OR private.is_admin());
$$;
GRANT EXECUTE ON FUNCTION public.get_activated_exam_ids(UUID) TO authenticated;

-- 17. Calculate exam result
CREATE OR REPLACE FUNCTION public.calculate_exam_result(p_attempt_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ans RECORD;
  v_auto NUMERIC := 0;
  v_manual NUMERIC := 0;
  v_max NUMERIC := 0;
  v_total NUMERIC := 0;
  v_pct NUMERIC := 0;
  v_passing NUMERIC := 70;
  v_passed BOOLEAN := FALSE;
  v_has_essay BOOLEAN := FALSE;
  v_all_essay_graded BOOLEAN := TRUE;
  v_grading_status TEXT;
  v_exam_id UUID;
  v_applicant_id UUID;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT (
    EXISTS (
      SELECT 1 FROM public.exam_attempts ea
      JOIN public.applicants a ON a.id = ea.applicant_id
      WHERE ea.id = p_attempt_id AND a.user_id = (SELECT auth.uid())
    )
    OR private.is_admin()
  ) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  SELECT exam_id, applicant_id INTO v_exam_id, v_applicant_id FROM public.exam_attempts WHERE id = p_attempt_id;
  SELECT COALESCE(passing_score, 70) INTO v_passing FROM public.exams WHERE id = v_exam_id;

  -- Sum maximum possible points across ALL questions in the exam (including unanswered ones)
  SELECT COALESCE(SUM(COALESCE(points, 0)), 0)
  INTO v_max
  FROM public.exam_questions
  WHERE exam_id = v_exam_id;

  SELECT EXISTS (
    SELECT 1 FROM public.exam_questions
    WHERE exam_id = v_exam_id AND question_type = 'essay'
  ) INTO v_has_essay;

  FOR v_ans IN
    SELECT ea.id, ea.points_earned, eq.question_type, eq.points, eqo.is_correct AS opt_correct
    FROM public.exam_answers ea
    JOIN public.exam_questions eq ON eq.id = ea.question_id
    LEFT JOIN public.exam_question_options eqo ON eqo.id = ea.selected_option_id
    WHERE ea.attempt_id = p_attempt_id
  LOOP
    IF v_ans.question_type <> 'essay' THEN
      IF v_ans.opt_correct IS TRUE THEN
        v_auto := v_auto + COALESCE(v_ans.points, 0);
        UPDATE public.exam_answers SET is_correct = TRUE, points_earned = COALESCE(v_ans.points, 0) WHERE id = v_ans.id;
      ELSE
        UPDATE public.exam_answers SET is_correct = FALSE, points_earned = 0 WHERE id = v_ans.id;
      END IF;
    ELSE
      IF v_ans.points_earned IS NOT NULL THEN
        v_manual := v_manual + v_ans.points_earned;
      ELSE
        v_all_essay_graded := FALSE;
      END IF;
    END IF;
  END LOOP;

  -- If the exam has essay questions that weren't answered at all, mark grading as partial until admin reviews
  IF v_has_essay AND EXISTS (
    SELECT 1 FROM public.exam_questions eq
    WHERE eq.exam_id = v_exam_id
      AND eq.question_type = 'essay'
      AND NOT EXISTS (
        SELECT 1 FROM public.exam_answers ea
        WHERE ea.attempt_id = p_attempt_id AND ea.question_id = eq.id AND ea.points_earned IS NOT NULL
      )
  ) THEN
    v_all_essay_graded := FALSE;
  END IF;

  v_total := v_auto + v_manual;
  v_pct := CASE WHEN v_max > 0 THEN ROUND((v_total / v_max) * 100, 2) ELSE 0 END;
  v_passed := v_pct >= v_passing;
  v_grading_status := CASE WHEN (NOT v_has_essay) OR v_all_essay_graded THEN 'completed' ELSE 'partial' END;

  INSERT INTO public.exam_results (
    attempt_id, total_points, max_points, percentage, passed,
    auto_graded_points, manual_graded_points, grading_status
  )
  VALUES (
    p_attempt_id, v_total, v_max, v_pct, v_passed,
    v_auto, v_manual, v_grading_status
  )
  ON CONFLICT (attempt_id) DO UPDATE SET
    total_points = EXCLUDED.total_points,
    max_points = EXCLUDED.max_points,
    percentage = EXCLUDED.percentage,
    passed = EXCLUDED.passed,
    auto_graded_points = EXCLUDED.auto_graded_points,
    manual_graded_points = EXCLUDED.manual_graded_points,
    grading_status = EXCLUDED.grading_status,
    updated_at = NOW();

  IF v_applicant_id IS NOT NULL THEN
    UPDATE public.applicants
    SET
      exam_score = v_pct,
      exam_status = CASE
        WHEN v_grading_status = 'completed' THEN (CASE WHEN v_passed THEN 'completed' ELSE 'failed' END)
        ELSE 'in_progress'
      END,
      updated_at = NOW()
    WHERE id = v_applicant_id;
  END IF;

  RETURN jsonb_build_object(
    'total_points', v_total,
    'max_points', v_max,
    'percentage', v_pct,
    'passed', v_passed
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.calculate_exam_result(UUID) TO authenticated;

-- 18. Document & Letter download tracking RPCs
CREATE OR REPLACE FUNCTION public.increment_generation_count(
  p_applicant_id UUID,
  p_template_id UUID,
  p_file_url TEXT DEFAULT NULL,
  p_file_size INTEGER DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT private.is_admin() AND NOT EXISTS (
    SELECT 1 FROM public.applicants
    WHERE id = p_applicant_id AND user_id = (SELECT auth.uid())
  ) THEN
    RAISE EXCEPTION 'Forbidden: cannot access another applicant''s document generations';
  END IF;

  INSERT INTO public.document_generations (
    applicant_id, template_id, generated_by, file_url, file_size,
    generation_count, last_generated_at
  )
  VALUES (
    p_applicant_id, p_template_id, (SELECT auth.uid()), p_file_url, p_file_size,
    1, NOW()
  )
  ON CONFLICT (applicant_id, template_id) DO UPDATE SET
    generation_count = public.document_generations.generation_count + 1,
    file_url = COALESCE(EXCLUDED.file_url, public.document_generations.file_url),
    file_size = COALESCE(EXCLUDED.file_size, public.document_generations.file_size),
    last_generated_at = NOW(),
    updated_at = NOW()
  RETURNING generation_count INTO v_count;

  UPDATE public.letter_templates
  SET usage_count = COALESCE(usage_count, 0) + 1
  WHERE id = p_template_id;

  RETURN v_count;
END;
$$;
GRANT EXECUTE ON FUNCTION public.increment_generation_count(UUID, UUID, TEXT, INTEGER) TO authenticated;

CREATE OR REPLACE FUNCTION public.track_document_generation_download(
  p_applicant_id UUID,
  p_template_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT private.is_admin() AND NOT EXISTS (
    SELECT 1 FROM public.applicants
    WHERE id = p_applicant_id AND user_id = (SELECT auth.uid())
  ) THEN
    RAISE EXCEPTION 'Forbidden: cannot access another applicant''s document generations';
  END IF;

  INSERT INTO public.document_generations (
    applicant_id, template_id, generated_by, download_count, downloaded_at
  )
  VALUES (p_applicant_id, p_template_id, (SELECT auth.uid()), 1, NOW())
  ON CONFLICT (applicant_id, template_id) DO UPDATE SET
    download_count = public.document_generations.download_count + 1,
    downloaded_at = NOW(),
    updated_at = NOW();
END;
$$;
GRANT EXECUTE ON FUNCTION public.track_document_generation_download(UUID, UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.track_letter_download(letter_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  UPDATE public.generated_letters
  SET
    download_count = COALESCE(download_count, 0) + 1,
    downloaded_at = NOW(),
    updated_at = NOW()
  WHERE id = letter_id;
END;
$$;
GRANT EXECUTE ON FUNCTION public.track_letter_download(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_get_document_download_details(p_applicant_id UUID)
RETURNS TABLE (
  document_id UUID,
  document_name TEXT,
  document_description TEXT,
  is_downloaded BOOLEAN,
  download_count INTEGER,
  last_downloaded TIMESTAMPTZ,
  access_rule TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin access required';
  END IF;

  RETURN QUERY
  SELECT
    lt.id AS document_id,
    lt.name AS document_name,
    lt.description AS document_description,
    (dg.id IS NOT NULL) AS is_downloaded,
    COALESCE(dg.download_count, dg.generation_count, 0)::integer AS download_count,
    COALESCE(dg.downloaded_at, dg.last_generated_at) AS last_downloaded,
    COALESCE(lt.access_rule, 'all') AS access_rule
  FROM public.letter_templates lt
  LEFT JOIN public.document_generations dg
    ON dg.template_id = lt.id AND dg.applicant_id = p_applicant_id
  WHERE lt.is_active = TRUE
    AND (lt.is_available_for_students = TRUE OR lt.is_self_service = TRUE)
  ORDER BY lt.name;
END;
$$;
GRANT EXECUTE ON FUNCTION public.admin_get_document_download_details(UUID) TO authenticated;

-- 19. Admin: Get table info for backup UI
CREATE OR REPLACE FUNCTION public.get_user_tables_info()
RETURNS TABLE (
  table_name TEXT,
  row_count BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rec RECORD;
  v_cnt BIGINT;
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin access required';
  END IF;

  FOR v_rec IN
    SELECT tablename::text AS tname
    FROM pg_tables
    WHERE schemaname = 'public'
    ORDER BY tablename
  LOOP
    EXECUTE format('SELECT COUNT(*)::bigint FROM public.%I', v_rec.tname) INTO v_cnt;
    table_name := v_rec.tname;
    row_count := v_cnt;
    RETURN NEXT;
  END LOOP;
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_user_tables_info() TO authenticated;
