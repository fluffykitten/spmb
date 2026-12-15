import { supabase } from './supabase';

export interface ActiveRegistrationBatch {
  id: string;
  name: string;
  start_date: string | null;
  end_date: string | null;
  entrance_fee_amount: number;
  administration_fee_amount: number;
  display_order: number;
}

export function getLocalTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`;
}

export function getBatchScheduleState(
  startDate?: string | null,
  endDate?: string | null,
): 'ongoing' | 'upcoming' | 'ended' | 'unscheduled' {
  if (!startDate && !endDate) return 'unscheduled';
  const today = getLocalTodayIso();
  if (startDate && today < startDate) return 'upcoming';
  if (endDate && today > endDate) return 'ended';
  return 'ongoing';
}

export function formatBatchDate(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return '-';
  return parsed.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Resolves the single authoritative active batch without relying on .maybeSingle(),
 * prioritizing the active batch whose date window covers today (within the target academic year).
 */
export async function resolveActiveRegistrationBatch(
  academicYearId?: string | null,
): Promise<ActiveRegistrationBatch | null> {
  let query = supabase
    .from('registration_batches')
    .select(
      'id, name, start_date, end_date, entrance_fee_amount, administration_fee_amount, display_order',
    )
    .eq('is_active', true)
    .order('display_order', { ascending: true })
    .order('start_date', { ascending: true });

  if (academicYearId) {
    query = query.eq('academic_year_id', academicYearId);
  }

  const { data, error } = await query;
  if (error || !data || data.length === 0) {
    return null;
  }

  const today = getLocalTodayIso();
  const inDateWindow = data.find(
    (b) => (!b.start_date || b.start_date <= today) && (!b.end_date || b.end_date >= today),
  );

  return (inDateWindow || data[0]) as ActiveRegistrationBatch;
}
