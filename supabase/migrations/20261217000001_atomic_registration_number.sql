-- ============================================================
-- Atomic, concurrency-safe student registration number generator
-- Format: SPMB-<KODE_TAHUN>-<4_DIGIT_SEQ> (e.g. SPMB-2728-0001)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.registration_number_counters (
  academic_year_code TEXT PRIMARY KEY,
  last_seq INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.registration_number_counters ENABLE ROW LEVEL SECURITY;

-- Drop legacy 0-argument signature so the new optional-argument function is unambiguous
DROP FUNCTION IF EXISTS public.generate_registration_number();

CREATE OR REPLACE FUNCTION public.generate_registration_number(
  p_academic_year_id UUID DEFAULT NULL
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_code TEXT;
  v_now_wib TIMESTAMP;
  v_year2 INTEGER;
  v_seq INTEGER;
  v_reg_number TEXT;
BEGIN
  IF pg_trigger_depth() = 0 AND (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_academic_year_id IS NOT NULL THEN
    SELECT code INTO v_code
    FROM public.academic_years
    WHERE id = p_academic_year_id
    LIMIT 1;
  END IF;

  IF v_code IS NULL OR TRIM(v_code) = '' THEN
    SELECT code INTO v_code
    FROM public.academic_years
    WHERE is_active = TRUE
    LIMIT 1;
  END IF;

  v_now_wib := NOW() AT TIME ZONE 'Asia/Jakarta';
  v_year2 := EXTRACT(YEAR FROM v_now_wib)::INTEGER % 100;

  IF v_code IS NULL OR TRIM(v_code) = '' THEN
    IF EXTRACT(MONTH FROM v_now_wib) >= 7 THEN
      v_code := LPAD(v_year2::TEXT, 2, '0') || LPAD(((v_year2 + 1) % 100)::TEXT, 2, '0');
    ELSE
      v_code := LPAD((((v_year2 - 1) + 100) % 100)::TEXT, 2, '0') || LPAD(v_year2::TEXT, 2, '0');
    END IF;
  ELSE
    v_code := UPPER(TRIM(v_code));
  END IF;

  LOOP
    INSERT INTO public.registration_number_counters (academic_year_code, last_seq, updated_at)
    VALUES (v_code, 1, NOW())
    ON CONFLICT (academic_year_code) DO UPDATE
      SET last_seq = public.registration_number_counters.last_seq + 1,
          updated_at = NOW()
    RETURNING last_seq INTO v_seq;

    v_reg_number := 'SPMB-' || v_code || '-' || LPAD(v_seq::TEXT, GREATEST(4, LENGTH(v_seq::TEXT)), '0');

    EXIT WHEN NOT EXISTS (
      SELECT 1
      FROM public.applicants a
      WHERE a.registration_number = v_reg_number
    );
  END LOOP;

  RETURN v_reg_number;
END;
$$;

GRANT EXECUTE ON FUNCTION public.generate_registration_number(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.assign_registration_number_on_submit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID;
  v_is_admin BOOLEAN;
BEGIN
  v_uid := (SELECT auth.uid());
  v_is_admin := COALESCE((SELECT private.is_admin()), FALSE);

  IF v_uid IS NOT NULL AND NOT v_is_admin THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.status = 'submitted' THEN
        NEW.registration_number := public.generate_registration_number(NEW.academic_year_id);
      ELSE
        NEW.registration_number := NULL;
      END IF;
    ELSE
      IF OLD.registration_number IS NOT NULL AND TRIM(OLD.registration_number) <> '' THEN
        NEW.registration_number := OLD.registration_number;
      ELSIF NEW.status = 'submitted' THEN
        NEW.registration_number := public.generate_registration_number(NEW.academic_year_id);
      ELSE
        NEW.registration_number := NULL;
      END IF;
    END IF;
  ELSE
    IF NEW.status = 'submitted' AND (NEW.registration_number IS NULL OR TRIM(NEW.registration_number) = '') THEN
      NEW.registration_number := public.generate_registration_number(NEW.academic_year_id);
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_assign_registration_number ON public.applicants;
CREATE TRIGGER trg_assign_registration_number
  BEFORE INSERT OR UPDATE ON public.applicants
  FOR EACH ROW
  EXECUTE FUNCTION public.assign_registration_number_on_submit();
