-- ============================================================
-- Student Document Requirements & Verified Uploads
-- ============================================================

CREATE TABLE IF NOT EXISTS public.document_requirements (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_required BOOLEAN NOT NULL DEFAULT TRUE,
  allowed_formats TEXT[] NOT NULL DEFAULT ARRAY['image/jpeg', 'image/png', 'application/pdf']::TEXT[],
  max_size_mb INTEGER NOT NULL DEFAULT 5 CHECK (max_size_mb > 0 AND max_size_mb <= 25),
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.student_document_submissions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  applicant_id UUID REFERENCES public.applicants(id) ON DELETE SET NULL,
  requirement_id UUID NOT NULL REFERENCES public.document_requirements(id) ON DELETE CASCADE,
  file_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size BIGINT NOT NULL DEFAULT 0,
  mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'revision_requested')),
  admin_notes TEXT,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, requirement_id)
);

CREATE INDEX IF NOT EXISTS idx_student_doc_submissions_user
  ON public.student_document_submissions(user_id);
CREATE INDEX IF NOT EXISTS idx_student_doc_submissions_requirement
  ON public.student_document_submissions(requirement_id);
CREATE INDEX IF NOT EXISTS idx_student_doc_submissions_status
  ON public.student_document_submissions(status);

-- RLS Policies
ALTER TABLE public.document_requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_document_submissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "document_requirements_select" ON public.document_requirements;
CREATE POLICY "document_requirements_select" ON public.document_requirements
  FOR SELECT TO authenticated
  USING (is_active = TRUE OR private.is_admin());

DROP POLICY IF EXISTS "document_requirements_admin_all" ON public.document_requirements;
CREATE POLICY "document_requirements_admin_all" ON public.document_requirements
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "student_doc_submissions_select" ON public.student_document_submissions;
CREATE POLICY "student_doc_submissions_select" ON public.student_document_submissions
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR private.is_admin());

DROP POLICY IF EXISTS "student_doc_submissions_insert" ON public.student_document_submissions;
CREATE POLICY "student_doc_submissions_insert" ON public.student_document_submissions
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) OR private.is_admin());

DROP POLICY IF EXISTS "student_doc_submissions_update" ON public.student_document_submissions;
CREATE POLICY "student_doc_submissions_update" ON public.student_document_submissions
  FOR UPDATE TO authenticated
  USING ((user_id = (SELECT auth.uid()) AND status <> 'approved') OR private.is_admin())
  WITH CHECK ((user_id = (SELECT auth.uid()) AND status <> 'approved') OR private.is_admin());

DROP POLICY IF EXISTS "student_doc_submissions_delete" ON public.student_document_submissions;
CREATE POLICY "student_doc_submissions_delete" ON public.student_document_submissions
  FOR DELETE TO authenticated
  USING ((user_id = (SELECT auth.uid()) AND status <> 'approved') OR private.is_admin());

-- Storage Bucket: student-uploads (Private)
INSERT INTO storage.buckets (id, name, public)
VALUES ('student-uploads', 'student-uploads', FALSE)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "student_uploads_select" ON storage.objects;
CREATE POLICY "student_uploads_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'student-uploads'
    AND (
      name LIKE ((SELECT auth.uid())::text || '/%')
      OR private.is_admin()
    )
  );

DROP POLICY IF EXISTS "student_uploads_insert" ON storage.objects;
CREATE POLICY "student_uploads_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'student-uploads'
    AND (
      name LIKE ((SELECT auth.uid())::text || '/%')
      OR private.is_admin()
    )
  );

DROP POLICY IF EXISTS "student_uploads_update" ON storage.objects;
CREATE POLICY "student_uploads_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'student-uploads'
    AND (
      name LIKE ((SELECT auth.uid())::text || '/%')
      OR private.is_admin()
    )
  )
  WITH CHECK (
    bucket_id = 'student-uploads'
    AND (
      name LIKE ((SELECT auth.uid())::text || '/%')
      OR private.is_admin()
    )
  );

DROP POLICY IF EXISTS "student_uploads_delete" ON storage.objects;
CREATE POLICY "student_uploads_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'student-uploads'
    AND (
      name LIKE ((SELECT auth.uid())::text || '/%')
      OR private.is_admin()
    )
  );

-- Seed 4 standard requirements if empty
INSERT INTO public.document_requirements (name, description, is_required, allowed_formats, max_size_mb, display_order, is_active)
SELECT v.name, v.description, v.is_required, v.allowed_formats, v.max_size_mb, v.display_order, TRUE
FROM (
  VALUES
    (
      'Pas Foto 3x4',
      'Pas foto terbaru berlatar belakang polos (merah/biru), tampak wajah jelas.',
      TRUE,
      ARRAY['image/jpeg', 'image/png']::TEXT[],
      2,
      1
    ),
    (
      'Kartu Keluarga (KK)',
      'Scan atau foto Kartu Keluarga yang masih berlaku dan terbaca jelas.',
      TRUE,
      ARRAY['application/pdf', 'image/jpeg', 'image/png']::TEXT[],
      5,
      2
    ),
    (
      'Akta Kelahiran',
      'Scan atau foto Akta Kelahiran calon peserta didik.',
      TRUE,
      ARRAY['application/pdf', 'image/jpeg', 'image/png']::TEXT[],
      5,
      3
    ),
    (
      'Rapor / Ijazah Terakhir',
      'Scan rapor semester terakhir atau ijazah/SKL dari sekolah asal.',
      TRUE,
      ARRAY['application/pdf', 'image/jpeg', 'image/png']::TEXT[],
      5,
      4
    )
) AS v(name, description, is_required, allowed_formats, max_size_mb, display_order)
WHERE NOT EXISTS (SELECT 1 FROM public.document_requirements);
