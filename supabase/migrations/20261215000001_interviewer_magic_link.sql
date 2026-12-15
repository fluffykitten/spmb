-- ============================================================
-- Passwordless Interviewer Portal (Magic Link per Interviewer)
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

ALTER TABLE public.interviewers
  ADD COLUMN IF NOT EXISTS access_token TEXT UNIQUE DEFAULT encode(gen_random_bytes(24), 'hex'),
  ADD COLUMN IF NOT EXISTS access_token_enabled BOOLEAN NOT NULL DEFAULT TRUE;

UPDATE public.interviewers
SET access_token = encode(gen_random_bytes(24), 'hex')
WHERE access_token IS NULL OR TRIM(access_token) = '';

CREATE INDEX IF NOT EXISTS idx_interviewers_access_token
  ON public.interviewers (access_token)
  WHERE access_token IS NOT NULL;

ALTER TABLE public.wawancara_criteria
  ADD COLUMN IF NOT EXISTS quick_tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE public.wawancara_question_bank
  ADD COLUMN IF NOT EXISTS quick_tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Seed tailored quick-tap chips for default interview questions (only if still empty)
UPDATE public.wawancara_question_bank
SET quick_tags = CASE question_text
  WHEN 'Mengapa kamu ingin bersekolah di sini?' THEN ARRAY['Tahu program/keunggulan sekolah', 'Motivasi dari diri sendiri', 'Keinginan orang tua', 'Belum punya alasan spesifik']
  WHEN 'Apa cita-citamu ketika besar nanti?' THEN ARRAY['Cita-cita jelas & terarah', 'Mampu menghubungkan dengan belajar', 'Antusias bercerita', 'Masih ragu / berubah-ubah']
  WHEN 'Ceritakan tentang dirimu, keluargamu, dan hobimu!' THEN ARRAY['Bercerita lancar & runtut', 'Percaya diri & ekspresif', 'Hobi/minat terlihat jelas', 'Masih malu-malu / singkat']
  WHEN 'Jika kamu bisa pergi ke mana saja, ke mana kamu akan pergi dan mengapa?' THEN ARRAY['Imajinatif & kreatif', 'Alasan logis & jelas', 'Berani berargumen', 'Perlu dipancing untuk menjelaskan']
  WHEN 'Siapa nama presiden Indonesia saat ini?' THEN ARRAY['Menjawab benar & cepat', 'Benar setelah diingatkan', 'Mengetahui wawasan tambahan', 'Belum tahu / kurang tepat']
  WHEN 'Apa ibu kota provinsi tempat tinggalmu?' THEN ARRAY['Menjawab benar & cepat', 'Benar dengan sedikit ragu', 'Mengenal wilayah sekitar', 'Belum tahu / kurang tepat']
  WHEN 'Apa yang akan kamu lakukan jika melihat temanmu kesulitan?' THEN ARRAY['Empati tinggi & sigap membantu', 'Berinisiatif melapor ke guru', 'Peduli namun masih malu-malu', 'Cenderung pasif']
  WHEN 'Bagaimana sikapmu ketika ada teman yang berbeda pendapat denganmu?' THEN ARRAY['Toleran & mau mendengarkan', 'Menghargai perbedaan pendapat', 'Mencari jalan tengah', 'Cenderung mempertahankan ego']
  WHEN 'Siapa yang paling mendukungmu untuk bersekolah di sini?' THEN ARRAY['Dukungan penuh kedua orang tua', 'Orang tua hadir & antusias', 'Didukung keluarga besar/wali', 'Dukungan kurang terlihat']
  WHEN 'Bagaimana orang tuamu membantumu belajar di rumah?' THEN ARRAY['Orang tua rutin mendampingi', 'Jadwal belajar di rumah teratur', 'Terbiasa belajar mandiri', 'Pendampingan di rumah minim']
  WHEN 'Mata pelajaran apa yang paling kamu sukai? Mengapa?' THEN ARRAY['Antusias & alasan jelas', 'Menunjukkan minat akademik kuat', 'Suka praktik/ekstrakurikuler', 'Belum ada mapel favorit']
  WHEN 'Ceritakan satu hal baru yang kamu pelajari minggu ini!' THEN ARRAY['Rasa ingin tahu tinggi', 'Daya ingat & pemahaman baik', 'Mampu menjelaskan kembali', 'Kesulitan mengingat hal baru']
  ELSE quick_tags
END
WHERE COALESCE(array_length(quick_tags, 1), 0) = 0;

-- Safe helper for candidate metadata extraction from applicants.dynamic_data
CREATE OR REPLACE FUNCTION private.resolve_interviewer_by_token(p_token TEXT)
RETURNS public.interviewers
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_interviewer public.interviewers%ROWTYPE;
BEGIN
  IF p_token IS NULL OR length(trim(p_token)) < 16 THEN
    RAISE EXCEPTION 'Link pewawancara tidak valid atau sudah dinonaktifkan';
  END IF;

  SELECT * INTO v_interviewer
  FROM public.interviewers
  WHERE access_token = trim(p_token)
    AND is_active = TRUE
    AND access_token_enabled = TRUE
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Link pewawancara tidak valid atau sudah dinonaktifkan';
  END IF;

  RETURN v_interviewer;
END;
$$;

-- 1. List schedules & scoring progress for a passwordless interviewer
CREATE OR REPLACE FUNCTION public.get_interviewer_portal_data(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_interviewer public.interviewers%ROWTYPE;
  v_school_name TEXT;
  v_schedules JSONB;
BEGIN
  v_interviewer := private.resolve_interviewer_by_token(p_token);

  SELECT COALESCE(
    CASE
      WHEN jsonb_typeof(value) = 'string' THEN value #>> '{}'
      ELSE value::text
    END,
    'Portal SPMB'
  )
  INTO v_school_name
  FROM public.app_config
  WHERE key = 'school_name'
  LIMIT 1;

  SELECT COALESCE(
    jsonb_agg(row_to_json(t)::jsonb ORDER BY t.proposed_date ASC NULLS LAST, t.proposed_time_start ASC NULLS LAST),
    '[]'::jsonb
  )
  INTO v_schedules
  FROM (
    SELECT
      ir.id AS request_id,
      ir.applicant_id,
      ir.status AS request_status,
      ir.proposed_date,
      ir.proposed_time_start,
      ir.proposed_time_end,
      ir.proposed_type,
      ir.meeting_link,
      ir.student_notes,
      ir.admin_notes,
      a.registration_number,
      a.interview_status AS applicant_interview_status,
      COALESCE(
        NULLIF(a.dynamic_data->>'nama_lengkap', ''),
        NULLIF(a.dynamic_data->>'full_name', ''),
        'Calon Siswa'
      ) AS candidate_name,
      COALESCE(
        NULLIF(a.dynamic_data->>'asal_sekolah', ''),
        NULLIF(a.dynamic_data->>'origin_school', ''),
        ''
      ) AS origin_school,
      COALESCE(
        NULLIF(a.dynamic_data->>'no_telepon', ''),
        NULLIF(a.dynamic_data->>'phone_number', ''),
        NULLIF(a.dynamic_data->>'telepon', ''),
        ''
      ) AS candidate_phone,
      wi.id AS interview_id,
      COALESCE(wi.status, 'not_started') AS scoring_status,
      COALESCE(wi.total_score, 0) AS total_score,
      COALESCE(wi.weighted_score, 0) AS weighted_score,
      COALESCE(wi.final_recommendation, '') AS final_recommendation,
      wi.updated_at AS scoring_updated_at
    FROM public.interview_requests ir
    JOIN public.applicants a ON a.id = ir.applicant_id
    LEFT JOIN LATERAL (
      SELECT id, status, total_score, weighted_score, final_recommendation, updated_at
      FROM public.wawancara_interviews w
      WHERE w.applicant_id = ir.applicant_id
      ORDER BY w.updated_at DESC NULLS LAST, w.created_at DESC
      LIMIT 1
    ) wi ON TRUE
    WHERE ir.interviewer_id = v_interviewer.id
      AND ir.status IN ('approved', 'completed')
  ) t;

  RETURN jsonb_build_object(
    'interviewer', jsonb_build_object(
      'id', v_interviewer.id,
      'full_name', v_interviewer.full_name,
      'email', v_interviewer.email,
      'specialization', v_interviewer.specialization
    ),
    'school_name', COALESCE(v_school_name, 'Portal SPMB'),
    'schedules', v_schedules
  );
END;
$$;

-- 2. Get or initialize a specific interview session + active criteria & question bank
CREATE OR REPLACE FUNCTION public.get_interviewer_session(p_token TEXT, p_request_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_interviewer public.interviewers%ROWTYPE;
  v_school_name TEXT;
  v_req public.interview_requests%ROWTYPE;
  v_app public.applicants%ROWTYPE;
  v_interview public.wawancara_interviews%ROWTYPE;
  v_birth_text TEXT;
  v_birth_date DATE;
  v_criteria JSONB;
  v_questions JSONB;
  v_scores JSONB;
  v_notes JSONB;
BEGIN
  v_interviewer := private.resolve_interviewer_by_token(p_token);

  SELECT * INTO v_req
  FROM public.interview_requests
  WHERE id = p_request_id
    AND interviewer_id = v_interviewer.id
    AND status IN ('approved', 'completed')
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Jadwal wawancara tidak ditemukan untuk pewawancara ini';
  END IF;

  SELECT * INTO v_app
  FROM public.applicants
  WHERE id = v_req.applicant_id
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Data calon siswa tidak ditemukan';
  END IF;

  SELECT COALESCE(
    CASE
      WHEN jsonb_typeof(value) = 'string' THEN value #>> '{}'
      ELSE value::text
    END,
    'Portal SPMB'
  )
  INTO v_school_name
  FROM public.app_config
  WHERE key = 'school_name'
  LIMIT 1;

  SELECT * INTO v_interview
  FROM public.wawancara_interviews
  WHERE applicant_id = v_req.applicant_id
  ORDER BY updated_at DESC NULLS LAST, created_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    v_birth_text := NULLIF(trim(COALESCE(v_app.dynamic_data->>'tanggal_lahir', '')), '');
    IF v_birth_text IS NOT NULL AND v_birth_text ~ '^\d{4}-\d{2}-\d{2}$' THEN
      v_birth_date := v_birth_text::date;
    ELSE
      v_birth_date := NULL;
    END IF;

    INSERT INTO public.wawancara_interviews (
      applicant_id,
      interviewer_id,
      academic_year_id,
      candidate_name,
      candidate_registration_no,
      candidate_origin_school,
      candidate_birth_date,
      candidate_parent_name,
      status
    )
    VALUES (
      v_app.id,
      v_interviewer.user_id,
      v_app.academic_year_id,
      COALESCE(NULLIF(v_app.dynamic_data->>'nama_lengkap', ''), NULLIF(v_app.dynamic_data->>'full_name', ''), 'Calon Siswa'),
      COALESCE(v_app.registration_number, ''),
      COALESCE(NULLIF(v_app.dynamic_data->>'asal_sekolah', ''), NULLIF(v_app.dynamic_data->>'origin_school', ''), ''),
      v_birth_date,
      COALESCE(
        NULLIF(v_app.dynamic_data->>'nama_ayah', ''),
        NULLIF(v_app.dynamic_data->>'nama_ibu', ''),
        NULLIF(v_app.dynamic_data->>'nama_wali', ''),
        ''
      ),
      'draft'
    )
    RETURNING * INTO v_interview;
  END IF;

  SELECT COALESCE(
    jsonb_agg(row_to_json(c)::jsonb ORDER BY c.sort_order ASC, c.created_at ASC),
    '[]'::jsonb
  )
  INTO v_criteria
  FROM public.wawancara_criteria c
  WHERE c.is_active = TRUE;

  SELECT COALESCE(
    jsonb_agg(row_to_json(q)::jsonb ORDER BY q.sort_order ASC, q.created_at ASC),
    '[]'::jsonb
  )
  INTO v_questions
  FROM public.wawancara_question_bank q
  WHERE q.is_active = TRUE;

  SELECT COALESCE(jsonb_agg(row_to_json(s)::jsonb), '[]'::jsonb)
  INTO v_scores
  FROM public.wawancara_scores s
  WHERE s.interview_id = v_interview.id;

  SELECT COALESCE(jsonb_agg(row_to_json(n)::jsonb ORDER BY n.created_at ASC), '[]'::jsonb)
  INTO v_notes
  FROM public.wawancara_notes n
  WHERE n.interview_id = v_interview.id;

  RETURN jsonb_build_object(
    'interviewer', jsonb_build_object(
      'id', v_interviewer.id,
      'full_name', v_interviewer.full_name,
      'email', v_interviewer.email,
      'specialization', v_interviewer.specialization
    ),
    'school_name', COALESCE(v_school_name, 'Portal SPMB'),
    'request', jsonb_build_object(
      'id', v_req.id,
      'proposed_date', v_req.proposed_date,
      'proposed_time_start', v_req.proposed_time_start,
      'proposed_time_end', v_req.proposed_time_end,
      'proposed_type', v_req.proposed_type,
      'meeting_link', v_req.meeting_link,
      'student_notes', v_req.student_notes,
      'admin_notes', v_req.admin_notes,
      'status', v_req.status
    ),
    'interview', row_to_json(v_interview)::jsonb,
    'criteria', v_criteria,
    'questions', v_questions,
    'scores', v_scores,
    'notes', v_notes
  );
END;
$$;

-- 3. Save (autosave/draft) or finalize interview scoring without login (allows later re-edits)
CREATE OR REPLACE FUNCTION public.save_interviewer_session(
  p_token TEXT,
  p_request_id UUID,
  p_payload JSONB,
  p_finalize BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_interviewer public.interviewers%ROWTYPE;
  v_req public.interview_requests%ROWTYPE;
  v_interview_id UUID;
  v_existing_status TEXT;
  v_new_status TEXT;
  v_total_score NUMERIC(4,2);
  v_weighted_score NUMERIC(4,2);
  v_recommendation TEXT;
  v_general_notes TEXT;
  v_score_item JSONB;
  v_note_item JSONB;
BEGIN
  v_interviewer := private.resolve_interviewer_by_token(p_token);

  SELECT * INTO v_req
  FROM public.interview_requests
  WHERE id = p_request_id
    AND interviewer_id = v_interviewer.id
    AND status IN ('approved', 'completed')
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Jadwal wawancara tidak ditemukan untuk pewawancara ini';
  END IF;

  SELECT id, status INTO v_interview_id, v_existing_status
  FROM public.wawancara_interviews
  WHERE applicant_id = v_req.applicant_id
  ORDER BY updated_at DESC NULLS LAST, created_at DESC
  LIMIT 1;

  IF v_interview_id IS NULL THEN
    INSERT INTO public.wawancara_interviews (
      applicant_id,
      interviewer_id,
      candidate_name,
      status
    )
    VALUES (
      v_req.applicant_id,
      v_interviewer.user_id,
      COALESCE(p_payload->>'candidate_name', 'Calon Siswa'),
      'draft'
    )
    RETURNING id, status INTO v_interview_id, v_existing_status;
  END IF;

  v_new_status := CASE
    WHEN p_finalize THEN 'completed'
    WHEN v_existing_status = 'completed' THEN 'completed'
    ELSE 'in_progress'
  END;

  v_total_score := LEAST(5, GREATEST(0, COALESCE((p_payload->>'total_score')::numeric, 0)))::numeric(4,2);
  v_weighted_score := LEAST(5, GREATEST(0, COALESCE((p_payload->>'weighted_score')::numeric, 0)))::numeric(4,2);
  v_recommendation := COALESCE(p_payload->>'final_recommendation', '');
  v_general_notes := COALESCE(p_payload->>'general_notes', '');

  UPDATE public.wawancara_interviews
  SET
    general_notes = v_general_notes,
    autosave_data = p_payload->'autosave_data',
    total_score = v_total_score,
    weighted_score = v_weighted_score,
    final_recommendation = CASE WHEN v_recommendation <> '' THEN v_recommendation ELSE final_recommendation END,
    status = v_new_status,
    updated_at = NOW()
  WHERE id = v_interview_id;

  IF jsonb_typeof(p_payload->'scores') = 'array' THEN
    FOR v_score_item IN SELECT * FROM jsonb_array_elements(p_payload->'scores')
    LOOP
      INSERT INTO public.wawancara_scores (interview_id, criteria_id, score, notes)
      VALUES (
        v_interview_id,
        (v_score_item->>'criteria_id')::uuid,
        LEAST(5, GREATEST(0, COALESCE((v_score_item->>'score')::integer, 0))),
        COALESCE(v_score_item->>'notes', '')
      )
      ON CONFLICT (interview_id, criteria_id)
      DO UPDATE SET
        score = EXCLUDED.score,
        notes = EXCLUDED.notes;
    END LOOP;
  END IF;

  IF jsonb_typeof(p_payload->'notes') = 'array' THEN
    DELETE FROM public.wawancara_notes WHERE interview_id = v_interview_id;

    FOR v_note_item IN SELECT * FROM jsonb_array_elements(p_payload->'notes')
    LOOP
      INSERT INTO public.wawancara_notes (interview_id, question_id, question_text, answer_text)
      VALUES (
        v_interview_id,
        NULLIF(v_note_item->>'question_id', '')::uuid,
        COALESCE(v_note_item->>'question_text', ''),
        COALESCE(v_note_item->>'answer_text', '')
      );
    END LOOP;
  END IF;

  IF p_finalize THEN
    UPDATE public.applicants
    SET interview_status = 'completed',
        updated_at = NOW()
    WHERE id = v_req.applicant_id;
  END IF;

  RETURN jsonb_build_object(
    'interview_id', v_interview_id,
    'status', v_new_status,
    'total_score', v_total_score,
    'weighted_score', v_weighted_score,
    'final_recommendation', v_recommendation,
    'updated_at', NOW()
  );
END;
$$;

-- 4. Admin-only helper to rotate/regenerate an interviewer's magic link token
CREATE OR REPLACE FUNCTION public.regenerate_interviewer_token(p_interviewer_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_new_token TEXT;
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  UPDATE public.interviewers
  SET
    access_token = encode(gen_random_bytes(24), 'hex'),
    access_token_enabled = TRUE,
    updated_at = NOW()
  WHERE id = p_interviewer_id
  RETURNING access_token INTO v_new_token;

  IF v_new_token IS NULL THEN
    RAISE EXCEPTION 'Pewawancara tidak ditemukan';
  END IF;

  RETURN v_new_token;
END;
$$;

REVOKE ALL ON FUNCTION private.resolve_interviewer_by_token(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_interviewer_portal_data(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_interviewer_session(TEXT, UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_interviewer_session(TEXT, UUID, JSONB, BOOLEAN) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.regenerate_interviewer_token(UUID) TO authenticated;
