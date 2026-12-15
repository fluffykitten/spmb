import { supabase } from './supabase';
import { sendWhatsAppNotification } from './whatsappNotification';
import { FIELD_NAMES, getFieldValue } from './fieldConstants';

export interface DocumentRequirement {
  id: string;
  name: string;
  description: string;
  is_required: boolean;
  allowed_formats: string[];
  max_size_mb: number;
  display_order: number;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export type DocumentSubmissionStatus = 'pending' | 'approved' | 'revision_requested';

export interface StudentDocumentSubmission {
  id: string;
  user_id: string;
  applicant_id: string | null;
  requirement_id: string;
  file_path: string;
  file_name: string;
  file_size: number;
  mime_type: string;
  status: DocumentSubmissionStatus;
  admin_notes: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminSubmissionRow extends StudentDocumentSubmission {
  requirement: DocumentRequirement | null;
  student_name: string;
  student_email: string;
  student_phone: string;
  registration_number: string | null;
}

const BUCKET = 'student-uploads';

export function formatAllowedFormatsLabel(formats: string[]): string {
  return (formats || [])
    .map((f) => {
      if (f === 'application/pdf') return 'PDF';
      if (f === 'image/jpeg' || f === 'image/jpg') return 'JPG';
      if (f === 'image/png') return 'PNG';
      return f.split('/').pop()?.toUpperCase() || f;
    })
    .filter((v, i, a) => a.indexOf(v) === i)
    .join(', ');
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function fetchActiveDocumentRequirements(): Promise<DocumentRequirement[]> {
  const { data, error } = await supabase
    .from('document_requirements')
    .select('*')
    .eq('is_active', true)
    .order('display_order', { ascending: true })
    .order('created_at', { ascending: true });

  if (error) throw error;
  return (data || []) as DocumentRequirement[];
}

export async function fetchAllDocumentRequirements(): Promise<DocumentRequirement[]> {
  const { data, error } = await supabase
    .from('document_requirements')
    .select('*')
    .order('display_order', { ascending: true })
    .order('created_at', { ascending: true });

  if (error) throw error;
  return (data || []) as DocumentRequirement[];
}

export async function saveDocumentRequirement(
  payload: Partial<DocumentRequirement> & { id?: string },
): Promise<void> {
  const row = {
    name: (payload.name || '').trim(),
    description: (payload.description || '').trim(),
    is_required: payload.is_required !== false,
    allowed_formats:
      payload.allowed_formats && payload.allowed_formats.length > 0
        ? payload.allowed_formats
        : ['application/pdf', 'image/jpeg', 'image/png'],
    max_size_mb: Number(payload.max_size_mb) || 5,
    display_order: Number(payload.display_order) || 0,
    is_active: payload.is_active !== false,
    updated_at: new Date().toISOString(),
  };

  if (payload.id) {
    const { error } = await supabase
      .from('document_requirements')
      .update(row)
      .eq('id', payload.id);
    if (error) throw error;
  } else {
    const { error } = await supabase.from('document_requirements').insert(row);
    if (error) throw error;
  }
}

export async function deleteDocumentRequirement(id: string): Promise<void> {
  const { error } = await supabase.from('document_requirements').delete().eq('id', id);
  if (error) throw error;
}

export async function fetchMyDocumentSubmissions(
  userId: string,
): Promise<StudentDocumentSubmission[]> {
  const { data, error } = await supabase
    .from('student_document_submissions')
    .select('*')
    .eq('user_id', userId);

  if (error) throw error;
  return (data || []) as StudentDocumentSubmission[];
}

export async function fetchUserSubmissionsWithRequirements(userId: string): Promise<
  Array<{
    requirement: DocumentRequirement;
    submission: StudentDocumentSubmission | null;
  }>
> {
  const [reqs, subs] = await Promise.all([
    fetchActiveDocumentRequirements(),
    fetchMyDocumentSubmissions(userId),
  ]);

  const subMap = new Map(subs.map((s) => [s.requirement_id, s]));
  return reqs.map((req) => ({
    requirement: req,
    submission: subMap.get(req.id) || null,
  }));
}

export async function uploadStudentDocument(params: {
  userId: string;
  applicantId: string | null;
  requirement: DocumentRequirement;
  file: File;
  existingFilePath?: string | null;
}): Promise<StudentDocumentSubmission> {
  const { userId, applicantId, requirement, file, existingFilePath } = params;

  const allowed = requirement.allowed_formats || [];
  if (allowed.length > 0 && !allowed.includes(file.type)) {
    throw new Error(
      `Format file tidak didukung. Gunakan: ${formatAllowedFormatsLabel(allowed)}`,
    );
  }

  const maxBytes = (requirement.max_size_mb || 5) * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error(`Ukuran file melebihi batas maksimal ${requirement.max_size_mb} MB`);
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || 'bin';
  const filePath = `${userId}/${requirement.id}_${Date.now()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(uploadError.message || 'Gagal mengunggah file ke storage');
  }

  const { data, error: upsertError } = await supabase
    .from('student_document_submissions')
    .upsert(
      {
        user_id: userId,
        applicant_id: applicantId,
        requirement_id: requirement.id,
        file_path: filePath,
        file_name: file.name,
        file_size: file.size,
        mime_type: file.type || 'application/octet-stream',
        status: 'pending',
        admin_notes: null,
        reviewed_by: null,
        reviewed_at: null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,requirement_id' },
    )
    .select('*')
    .single();

  if (upsertError) {
    // Cleanup newly uploaded file if DB upsert fails
    await supabase.storage.from(BUCKET).remove([filePath]).catch(() => {});
    throw new Error(upsertError.message || 'Gagal menyimpan data unggahan berkas');
  }

  // Clean up previous storage file to avoid orphan objects
  if (existingFilePath && existingFilePath !== filePath) {
    await supabase.storage.from(BUCKET).remove([existingFilePath]).catch(() => {});
  }

  return data as StudentDocumentSubmission;
}

export async function deleteStudentDocumentSubmission(
  submission: StudentDocumentSubmission,
): Promise<void> {
  const { error } = await supabase
    .from('student_document_submissions')
    .delete()
    .eq('id', submission.id);

  if (error) throw error;

  if (submission.file_path) {
    await supabase.storage.from(BUCKET).remove([submission.file_path]).catch(() => {});
  }
}

export async function getStudentUploadSignedUrl(
  filePath: string,
  expiresInSeconds = 3600,
): Promise<string | null> {
  if (!filePath) return null;
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(filePath, expiresInSeconds);

  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export async function fetchAdminDocumentSubmissions(): Promise<AdminSubmissionRow[]> {
  const [subsRes, reqsRes, profilesRes, applicantsRes] = await Promise.all([
    supabase
      .from('student_document_submissions')
      .select('*')
      .order('updated_at', { ascending: false }),
    supabase.from('document_requirements').select('*'),
    supabase.from('profiles').select('user_id, full_name, email, phone_number, phone'),
    supabase.from('applicants').select('id, user_id, registration_number, dynamic_data'),
  ]);

  if (subsRes.error) throw subsRes.error;

  const reqMap = new Map((reqsRes.data || []).map((r: any) => [r.id, r as DocumentRequirement]));
  const profileMap = new Map((profilesRes.data || []).map((p: any) => [p.user_id, p]));
  const applicantMap = new Map((applicantsRes.data || []).map((a: any) => [a.user_id, a]));

  return (subsRes.data || []).map((sub: any) => {
    const profile = profileMap.get(sub.user_id);
    const applicant = applicantMap.get(sub.user_id);
    const dd = applicant?.dynamic_data || {};

    const dynamicName = getFieldValue(dd, FIELD_NAMES.NAMA_LENGKAP);
    const dynamicPhone = getFieldValue(dd, FIELD_NAMES.NO_TELEPON);

    return {
      ...sub,
      requirement: reqMap.get(sub.requirement_id) || null,
      student_name: dynamicName || profile?.full_name || 'Calon Siswa',
      student_email: profile?.email || '',
      student_phone: dynamicPhone || profile?.phone_number || profile?.phone || '',
      registration_number: applicant?.registration_number || null,
    } as AdminSubmissionRow;
  });
}

export async function reviewStudentDocumentSubmission(params: {
  submissionId: string;
  reviewerUserId: string;
  status: DocumentSubmissionStatus;
  adminNotes?: string | null;
  applicantId?: string | null;
  notifyStudentPhone?: string;
  studentName?: string;
  documentName?: string;
}): Promise<void> {
  const {
    submissionId,
    reviewerUserId,
    status,
    adminNotes,
    applicantId,
    notifyStudentPhone,
    studentName,
    documentName,
  } = params;

  const { error } = await supabase
    .from('student_document_submissions')
    .update({
      status,
      admin_notes: status === 'revision_requested' ? (adminNotes || '').trim() || null : null,
      reviewed_by: reviewerUserId,
      reviewed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', submissionId);

  if (error) throw error;

  if (status === 'revision_requested' && notifyStudentPhone) {
    const msg =
      `Berkas *"${documentName || 'Persyaratan'}"* Anda perlu diunggah ulang.` +
      (adminNotes?.trim() ? `\n\nCatatan Panitia:\n${adminNotes.trim()}` : '') +
      `\n\nSilakan login ke portal siswa dan buka menu Upload Berkas untuk mengunggah ulang file yang sesuai.`;

    sendWhatsAppNotification({
      phone: notifyStudentPhone,
      templateKey: 'custom_message',
      variables: {
        nama_lengkap: studentName || 'Calon Siswa',
        message_content: msg,
      },
      applicantId: applicantId || undefined,
    }).catch((err) => {
      console.warn('[studentDocuments] WhatsApp notice skipped/failed:', err);
    });
  }
}
