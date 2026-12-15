import { supabase } from './supabase';

export interface WhatsAppNotificationParams {
  phone: string;
  templateKey: string;
  variables: Record<string, any>;
  applicantId?: string;
}

export interface WhatsAppTemplate {
  id: string;
  template_key: string;
  template_name: string;
  message_body: string;
  variables: string[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface WhatsAppLog {
  id: string;
  recipient_phone: string;
  recipient_name: string | null;
  message_type: string;
  message_body: string;
  status: 'pending' | 'sent' | 'failed';
  error_message: string | null;
  applicant_id: string | null;
  sent_by: string | null;
  sent_at: string | null;
  retry_count: number;
  created_at: string;
}

export function formatPhoneNumber(phone: string): string {
  let cleaned = phone.replace(/\D/g, '');

  if (cleaned.startsWith('0')) {
    cleaned = '62' + cleaned.substring(1);
  } else if (!cleaned.startsWith('62')) {
    cleaned = '62' + cleaned;
  }

  return cleaned;
}

export function validatePhoneNumber(phone: string): boolean {
  const cleaned = phone.replace(/\D/g, '');

  if (cleaned.startsWith('08')) {
    return cleaned.length >= 10 && cleaned.length <= 13;
  } else if (cleaned.startsWith('628')) {
    return cleaned.length >= 11 && cleaned.length <= 14;
  }

  return false;
}

export async function isWhatsAppEnabled(): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from('app_config')
      .select('value')
      .eq('key', 'fonnte_enabled')
      .maybeSingle();

    if (error || !data) {
      return false;
    }

    return data.value === true || data.value === 'true';
  } catch (error) {
    console.error('Error checking WhatsApp enabled status:', error);
    return false;
  }
}

export async function getWhatsAppTemplate(templateKey: string): Promise<WhatsAppTemplate | null> {
  try {
    const { data, error } = await supabase
      .from('whatsapp_templates')
      .select('*')
      .eq('template_key', templateKey)
      .eq('is_active', true)
      .maybeSingle();

    if (error) {
      console.error('Error fetching WhatsApp template:', error);
      return null;
    }

    return data;
  } catch (error) {
    console.error('Error fetching WhatsApp template:', error);
    return null;
  }
}

export async function getAllWhatsAppTemplates(): Promise<WhatsAppTemplate[]> {
  try {
    const { data, error } = await supabase
      .from('whatsapp_templates')
      .select('*')
      .order('template_name');

    if (error) {
      console.error('Error fetching WhatsApp templates:', error);
      return [];
    }

    return data || [];
  } catch (error) {
    console.error('Error fetching WhatsApp templates:', error);
    return [];
  }
}

export function replaceTemplateVariables(template: string, variables: Record<string, any>): string {
  let result = template;

  for (const [key, value] of Object.entries(variables)) {
    const placeholder = `{{${key}}}`;
    result = result.replace(new RegExp(placeholder, 'g'), String(value || ''));
  }

  return result;
}

async function extractInvokeError(fnError: any, result: any, fallback: string): Promise<string> {
  if (result?.error) {
    return String(result.error);
  }
  if (fnError?.context && typeof fnError.context.json === 'function') {
    try {
      const body = await fnError.context.json();
      if (body?.error) return String(body.error);
      if (body?.message) return String(body.message);
    } catch {
      // Ignore parse failure
    }
  }
  return fnError?.message || fallback;
}

export async function sendWhatsAppNotification(params: WhatsAppNotificationParams): Promise<{
  success: boolean;
  message?: string;
  error?: string;
}> {
  try {
    let targetPhone = params.phone;

    // Override phone number if applicantId is provided to ensure we always 
    // send to the registered account phone number (user profile)
    if (params.applicantId) {
      try {
        const { data: applicant } = await supabase
          .from('applicants')
          .select('user_id')
          .eq('id', params.applicantId)
          .maybeSingle();

        if (applicant?.user_id) {
          const { data: profile } = await supabase
            .from('profiles')
            .select('phone_number')
            .eq('user_id', applicant.user_id)
            .maybeSingle();

          if (profile?.phone_number) {
            targetPhone = profile.phone_number;
            console.log(`[WhatsApp] Using registered profile phone number for applicant ${params.applicantId}`);
          }
        }
      } catch (err) {
        console.warn('[WhatsApp] Failed to fetch profile phone number, falling back to provided phone:', err);
      }
    }

    if (!targetPhone) {
      return {
        success: false,
        error: 'No phone number provided or found in profile'
      };
    }

    const formattedPhone = formatPhoneNumber(targetPhone);

    if (!validatePhoneNumber(targetPhone)) {
      return {
        success: false,
        error: 'Invalid phone number format'
      };
    }

    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      return {
        success: false,
        error: 'Not authenticated'
      };
    }

    const { data: result, error: fnError } = await supabase.functions.invoke('send-whatsapp', {
      body: {
        mode: 'single',
        phone: formattedPhone,
        templateKey: params.templateKey,
        variables: params.variables,
        applicantId: params.applicantId,
      },
    });

    if (fnError) {
      return {
        success: false,
        error: await extractInvokeError(fnError, result, 'Failed to send WhatsApp notification')
      };
    }

    return {
      success: Boolean(result?.success),
      message: result?.message,
      error: result?.error
    };
  } catch (error) {
    console.error('Error sending WhatsApp notification:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to send WhatsApp notification'
    };
  }
}

export interface WhatsAppGroupNotificationParams {
  templateKey?: string;
  variables?: Record<string, any>;
  message?: string;
  applicantId?: string;
  groupId?: string;
}

export async function sendWhatsAppGroupNotification(params: WhatsAppGroupNotificationParams): Promise<{
  success: boolean;
  message?: string;
  error?: string;
}> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      return { success: false, error: 'Not authenticated' };
    }

    const { data: result, error: fnError } = await supabase.functions.invoke('send-whatsapp', {
      body: {
        mode: 'group',
        templateKey: params.templateKey,
        variables: params.variables,
        message: params.message,
        applicantId: params.applicantId,
        groupId: params.groupId,
      },
    });

    if (fnError) {
      return {
        success: false,
        error: await extractInvokeError(fnError, result, 'Failed to send group notification')
      };
    }

    return {
      success: Boolean(result?.success),
      message: result?.message,
      error: result?.error,
    };
  } catch (error) {
    console.error('Error sending group notification:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to send group notification'
    };
  }
}

export interface FonnteGroupOption {
  id: string;
  name: string;
}

export async function fetchFonnteGroups(token?: string): Promise<{
  success: boolean;
  groups: FonnteGroupOption[];
  error?: string;
}> {
  try {
    const { data: result, error: fnError } = await supabase.functions.invoke('send-whatsapp', {
      body: {
        mode: 'get_groups',
        token,
      },
    });

    if (fnError) {
      return {
        success: false,
        groups: [],
        error: await extractInvokeError(fnError, result, 'Failed to fetch WhatsApp groups')
      };
    }

    return {
      success: Boolean(result?.success),
      groups: Array.isArray(result?.groups) ? result.groups : [],
      error: result?.error,
    };
  } catch (error) {
    console.error('Error fetching Fonnte groups:', error);
    return {
      success: false,
      groups: [],
      error: error instanceof Error ? error.message : 'Failed to fetch WhatsApp groups'
    };
  }
}

export async function getWhatsAppLogs(applicantId?: string, limit: number = 10): Promise<WhatsAppLog[]> {
  try {
    let query = supabase
      .from('whatsapp_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (applicantId) {
      query = query.eq('applicant_id', applicantId);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Error fetching WhatsApp logs:', error);
      return [];
    }

    return data || [];
  } catch (error) {
    console.error('Error fetching WhatsApp logs:', error);
    return [];
  }
}

export async function getWhatsAppStats(period: 'today' | 'week' | 'month' = 'today'): Promise<{
  total: number;
  sent: number;
  failed: number;
  successRate: number;
}> {
  try {
    const now = new Date();
    let startDate: Date;

    switch (period) {
      case 'today':
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        break;
      case 'week':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case 'month':
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        break;
    }

    const { data, error } = await supabase
      .from('whatsapp_logs')
      .select('status')
      .gte('created_at', startDate.toISOString());

    if (error) {
      console.error('Error fetching WhatsApp stats:', error);
      return { total: 0, sent: 0, failed: 0, successRate: 0 };
    }

    const total = data?.length || 0;
    const sent = data?.filter((log: any) => log.status === 'sent').length || 0;
    const failed = data?.filter((log: any) => log.status === 'failed').length || 0;
    const successRate = total > 0 ? (sent / total) * 100 : 0;

    return { total, sent, failed, successRate };
  } catch (error) {
    console.error('Error fetching WhatsApp stats:', error);
    return { total: 0, sent: 0, failed: 0, successRate: 0 };
  }
}

export async function retryFailedNotification(logId: string): Promise<{
  success: boolean;
  message?: string;
  error?: string;
}> {
  try {
    const { data: log, error: logError } = await supabase
      .from('whatsapp_logs')
      .select('*')
      .eq('id', logId)
      .maybeSingle();

    if (logError || !log) {
      return {
        success: false,
        error: 'Notification log not found'
      };
    }

    if (log.status !== 'failed') {
      return {
        success: false,
        error: 'Can only retry failed notifications'
      };
    }

    const templateKey = log.message_type;
    const phone = log.recipient_phone;
    const applicantId = log.applicant_id;

    const { data: template } = await supabase
      .from('whatsapp_templates')
      .select('*')
      .eq('template_key', templateKey)
      .maybeSingle();

    if (!template) {
      return {
        success: false,
        error: 'Template not found'
      };
    }

    const variables: Record<string, any> = {};
    if (log.recipient_name) {
      variables.nama_lengkap = log.recipient_name;
    }

    await supabase
      .from('whatsapp_logs')
      .update({ retry_count: log.retry_count + 1 })
      .eq('id', logId);

    if (log.message_body) {
      const { data: result, error: fnError } = await supabase.functions.invoke('send-whatsapp', {
        body: {
          mode: 'single',
          phone,
          templateKey,
          message: log.message_body,
          applicantId: applicantId || undefined,
          recipientName: log.recipient_name || undefined,
        },
      });

      if (fnError) {
        return { success: false, error: fnError.message || 'Failed to retry notification' };
      }

      return {
        success: Boolean(result?.success),
        message: result?.message,
        error: result?.error,
      };
    }

    return await sendWhatsAppNotification({
      phone,
      templateKey,
      variables,
      applicantId: applicantId || undefined
    });
  } catch (error) {
    console.error('Error retrying notification:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to retry notification'
    };
  }
}
