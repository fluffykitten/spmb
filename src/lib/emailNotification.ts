import { supabase } from './supabase';

export interface EmailNotificationParams {
  to: string;
  templateKey?: string;
  variables?: Record<string, unknown>;
  subject?: string;
  htmlBody?: string;
  textBody?: string;
  recipientType?: 'student' | 'interviewer' | 'admin';
}

export async function sendEmailNotification(
  params: EmailNotificationParams
): Promise<{ success: boolean; emailId?: string; error?: string }> {
  try {
    const trimmedEmail = params.to?.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      return { success: false, error: 'Email penerima tidak valid' };
    }

    const { data, error } = await supabase.functions.invoke('send-email', {
      body: {
        to: trimmedEmail,
        template_key: params.templateKey,
        variables: params.variables || {},
        subject: params.subject,
        html_body: params.htmlBody,
        text_body: params.textBody,
        recipient_type: params.recipientType || 'student',
      },
    });

    if (error) {
      let errMsg = error.message || 'Gagal mengirim email';
      if ((error as any).context && typeof (error as any).context.json === 'function') {
        try {
          const body = await (error as any).context.json();
          if (body?.error) errMsg = String(body.error);
        } catch {
          // Ignore non-JSON error context
        }
      }
      return { success: false, error: errMsg };
    }

    if (data && !data.success) {
      return { success: false, error: data.error || 'Gagal mengirim email' };
    }

    return { success: true, emailId: data?.email_id || undefined };
  } catch (err) {
    console.error('[EmailNotification] Unexpected error:', err);
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Gagal mengirim email',
    };
  }
}
