import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { getAdminClient, requireAdminUser } from '../_shared/auth.ts';

function formatPhoneNumber(phone: string, countryCode: string): string {
  let cleaned = phone.replace(/\D/g, '');
  if (cleaned.startsWith('0')) {
    cleaned = countryCode + cleaned.substring(1);
  } else if (!cleaned.startsWith(countryCode)) {
    cleaned = countryCode + cleaned;
  }
  return cleaned;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderConditional(template: string, key: string, value?: string | null): string {
  const blockRegex = new RegExp(`\\{\\{#if ${key}\\}\\}([\\s\\S]*?)\\{\\{\\/if\\}\\}`, 'g');
  if (value) {
    return template
      .replace(blockRegex, '$1')
      .replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value);
  }
  return template.replace(blockRegex, '');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const auth = await requireAdminUser(req);
    if (auth.error || !auth.user) {
      return jsonResponse({ error: auth.error }, auth.status);
    }

    const adminClient = getAdminClient();
    const {
      interview_request_id,
      interviewer_id,
      interviewer_email,
      interviewer_name,
      student_name,
      registration_number,
      interview_date,
      interview_time,
      interview_type,
      meeting_link,
      admin_notes,
    } = await req.json();

    if (!interviewer_email || !interviewer_name || !student_name) {
      return jsonResponse({ error: 'Missing required fields' }, 400);
    }

    const interviewerRes = interviewer_id
      ? await adminClient
          .from('interviewers')
          .select('phone, whatsapp_notifications, email_notifications, user_id')
          .eq('id', interviewer_id)
          .maybeSingle()
      : { data: null };
    const interviewerData = interviewerRes.data;

    let emailSuccess = false;
    let emailError: string | null = null;
    let whatsappSuccess = false;
    let whatsappError: string | null = null;

    if (interviewerData?.email_notifications !== false) {
      const { data: template, error: tplErr } = await adminClient
        .from('email_templates')
        .select('*')
        .eq('template_key', 'interview_assigned')
        .eq('is_active', true)
        .maybeSingle();

      if (tplErr || !template) {
        emailError = 'Email template interview_assigned tidak ditemukan atau tidak aktif';
      } else {
        const replaceVars = (str: string, htmlSafe: boolean) => {
          const fmt = (v: unknown, fallback = '-') => {
            const raw = String(v ?? fallback);
            return htmlSafe ? escapeHtml(raw) : raw;
          };
          return str
            .replace(/\{\{interviewer_name\}\}/g, fmt(interviewer_name, ''))
            .replace(/\{\{student_name\}\}/g, fmt(student_name, ''))
            .replace(/\{\{registration_number\}\}/g, fmt(registration_number, '-'))
            .replace(/\{\{interview_date\}\}/g, fmt(interview_date, '-'))
            .replace(/\{\{interview_time\}\}/g, fmt(interview_time, '-'))
            .replace(/\{\{interview_type\}\}/g, fmt(interview_type, '-'));
        };

        const subject = replaceVars(template.subject, false);
        let htmlBody = replaceVars(template.html_body, true);
        let textBody = replaceVars(template.text_body, false);

        htmlBody = renderConditional(
          renderConditional(htmlBody, 'meeting_link', meeting_link ? escapeHtml(String(meeting_link)) : null),
          'admin_notes',
          admin_notes ? escapeHtml(String(admin_notes)) : null
        );
        textBody = renderConditional(
          renderConditional(textBody, 'meeting_link', meeting_link),
          'admin_notes',
          admin_notes
        );

        const resendApiKey = Deno.env.get('RESEND_API_KEY');
        if (!resendApiKey) {
          emailError = 'RESEND_API_KEY not configured';
          await adminClient.from('email_logs').insert({
            recipient_email: interviewer_email,
            recipient_type: 'interviewer',
            email_type: 'interview_assigned',
            subject,
            status: 'failed',
            error_message: emailError,
            interview_request_id: interview_request_id || null,
            sent_by: auth.user.id,
          });
        } else {
          try {
            const fromAddress = Deno.env.get('EMAIL_FROM') || 'SPMB <onboarding@resend.dev>';
            const emailResponse = await fetch('https://api.resend.com/emails', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${resendApiKey}`,
              },
              body: JSON.stringify({
                from: fromAddress,
                to: [interviewer_email],
                subject,
                html: htmlBody,
                text: textBody,
              }),
            });

            const rawText = await emailResponse.text();
            let emailResult: any = null;
            try {
              emailResult = rawText ? JSON.parse(rawText) : {};
            } catch {
              emailResult = { message: rawText || `HTTP ${emailResponse.status}` };
            }

            emailSuccess = emailResponse.ok;
            if (!emailSuccess) {
              emailError = emailResult?.message || emailResult?.error || JSON.stringify(emailResult);
            }

            await adminClient.from('email_logs').insert({
              recipient_email: interviewer_email,
              recipient_type: 'interviewer',
              email_type: 'interview_assigned',
              subject,
              status: emailSuccess ? 'sent' : 'failed',
              error_message: emailSuccess ? null : emailError,
              interview_request_id: interview_request_id || null,
              sent_by: auth.user.id,
              sent_at: emailSuccess ? new Date().toISOString() : null,
            });
          } catch (fetchErr) {
            emailError = fetchErr instanceof Error ? fetchErr.message : 'Failed to call Resend API';
            await adminClient.from('email_logs').insert({
              recipient_email: interviewer_email,
              recipient_type: 'interviewer',
              email_type: 'interview_assigned',
              subject,
              status: 'failed',
              error_message: emailError,
              interview_request_id: interview_request_id || null,
              sent_by: auth.user.id,
            });
          }
        }
      }
    }

    if (interviewerData?.phone && interviewerData?.whatsapp_notifications) {
      const { data: configRows } = await adminClient
        .from('app_config')
        .select('key, value')
        .in('key', ['fonnte_api_token', 'fonnte_country_code', 'fonnte_enabled']);

      const configMap = new Map((configRows || []).map((c: { key: string; value: unknown }) => [c.key, c.value]));
      const fonnteEnabled = configMap.get('fonnte_enabled') === true || configMap.get('fonnte_enabled') === 'true';
      const fonnteToken = configMap.get('fonnte_api_token');
      const countryCode = String(configMap.get('fonnte_country_code') || '62');

      if (fonnteEnabled && fonnteToken) {
        const whatsappMessage = `🎯 *Penugasan Interview Baru*\n\nHalo ${interviewer_name},\n\nAnda telah ditugaskan untuk melakukan interview dengan calon siswa:\n\n👤 *Nama Siswa:* ${student_name}\n📝 *No. Registrasi:* ${registration_number}\n📅 *Tanggal:* ${interview_date}\n⏰ *Waktu:* ${interview_time}\n📍 *Tipe:* ${interview_type}${meeting_link ? `\n🔗 *Link Meeting:* ${meeting_link}` : ''}${admin_notes ? `\n\n📌 *Catatan Admin:* ${admin_notes}` : ''}\n\nTerima kasih atas dedikasi Anda!`;
        const formattedPhone = formatPhoneNumber(interviewerData.phone, countryCode);
        const logId = crypto.randomUUID();

        await adminClient.from('whatsapp_logs').insert({
          id: logId,
          recipient_phone: formattedPhone,
          recipient_name: interviewer_name,
          message_type: 'interview_assigned',
          message_body: whatsappMessage,
          status: 'pending',
          interview_request_id: interview_request_id || null,
          recipient_user_id: interviewerData.user_id || null,
          sent_by: auth.user.id,
        });

        try {
          const formData = new URLSearchParams();
          formData.append('target', formattedPhone);
          formData.append('message', whatsappMessage);
          formData.append('countryCode', countryCode);

          const resp = await fetch('https://api.fonnte.com/send', {
            method: 'POST',
            headers: {
              Authorization: String(fonnteToken).replace(/^"+|"+$/g, ''),
            },
            body: formData,
          });
          const result = await resp.json();
          if (resp.ok && result.status !== false) {
            await adminClient
              .from('whatsapp_logs')
              .update({ status: 'sent', sent_at: new Date().toISOString() })
              .eq('id', logId);
            whatsappSuccess = true;
          } else {
            whatsappError = result.reason || result.message || 'Unknown error from Fonnte API';
            await adminClient
              .from('whatsapp_logs')
              .update({ status: 'failed', error_message: whatsappError })
              .eq('id', logId);
          }
        } catch (apiErr) {
          whatsappError = apiErr instanceof Error ? apiErr.message : 'Failed to send WhatsApp message';
          await adminClient
            .from('whatsapp_logs')
            .update({ status: 'failed', error_message: whatsappError })
            .eq('id', logId);
        }
      }
    }

    return jsonResponse({
      success: true,
      email_sent: emailSuccess,
      email_error: emailError,
      whatsapp_sent: whatsappSuccess,
      whatsapp_error: whatsappError,
    });
  } catch (err) {
    console.error('notify-interviewer error:', err);
    return jsonResponse({ error: err instanceof Error ? err.message : 'Internal server error' }, 500);
  }
});
