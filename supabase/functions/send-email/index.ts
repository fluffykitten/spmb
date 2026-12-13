import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { getAdminClient, requireAuthenticatedUser } from '../_shared/auth.ts';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderTemplateString(
  template: string,
  variables: Record<string, unknown>,
  htmlSafe: boolean
): string {
  let output = template;

  // Process simple {{#if key}}...{{/if}} blocks first
  output = output.replace(
    /\{\{#if\s+([a-zA-Z0-9_]+)\}\}([\s\S]*?)\{\{\/if\}\}/g,
    (_match, key, inner) => {
      const val = variables[key];
      return val !== undefined && val !== null && String(val).trim() !== '' ? inner : '';
    }
  );

  // Replace {{key}} placeholders
  output = output.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (_match, key) => {
    const raw = variables[key];
    if (raw === undefined || raw === null) return '';
    const str = String(raw);
    return htmlSafe ? escapeHtml(str) : str;
  });

  return output;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const auth = await requireAuthenticatedUser(req);
    if (auth.error || !auth.user) {
      return jsonResponse({ error: auth.error }, auth.status);
    }

    const adminClient = getAdminClient();
    const isAdmin = auth.profile?.role === 'admin';

    const body = await req.json();
    const {
      to,
      template_key,
      variables = {},
      subject: customSubject,
      html_body: customHtmlBody,
      text_body: customTextBody,
      recipient_type = 'student',
    } = body;

    if (!to || typeof to !== 'string' || !to.includes('@')) {
      return jsonResponse({ error: 'Valid recipient email (to) is required' }, 400);
    }

    const normalizedTo = to.trim().toLowerCase();

    // Non-admin users can only send email notifications to their own verified email address
    if (!isAdmin) {
      const ownEmail = auth.user.email?.trim().toLowerCase() || '';
      if (!ownEmail || normalizedTo !== ownEmail) {
        return jsonResponse({ error: 'Forbidden: cannot send email to another user' }, 403);
      }
    }

    let finalSubject = '';
    let finalHtml = '';
    let finalText = '';
    const emailType = template_key || 'custom_email';

    if (template_key) {
      const { data: tpl, error: tplErr } = await adminClient
        .from('email_templates')
        .select('*')
        .eq('template_key', String(template_key))
        .eq('is_active', true)
        .maybeSingle();

      if (tplErr || !tpl) {
        return jsonResponse(
          { error: `Email template '${template_key}' not found or inactive` },
          404
        );
      }

      const varsObj = (variables && typeof variables === 'object' ? variables : {}) as Record<
        string,
        unknown
      >;
      finalSubject = renderTemplateString(tpl.subject, varsObj, false);
      finalHtml = renderTemplateString(tpl.html_body, varsObj, true);
      finalText = renderTemplateString(tpl.text_body, varsObj, false);
    } else if (isAdmin && customSubject && (customHtmlBody || customTextBody)) {
      finalSubject = String(customSubject);
      finalHtml = customHtmlBody ? String(customHtmlBody) : `<p>${escapeHtml(String(customTextBody))}</p>`;
      finalText = customTextBody ? String(customTextBody) : String(customSubject);
    } else {
      return jsonResponse(
        { error: 'Either template_key or (for admins) subject + html_body/text_body is required' },
        400
      );
    }

    const resendApiKey = Deno.env.get('RESEND_API_KEY');
    if (!resendApiKey) {
      await adminClient.from('email_logs').insert({
        recipient_email: normalizedTo,
        recipient_type: String(recipient_type),
        email_type: String(emailType),
        subject: finalSubject,
        status: 'failed',
        error_message: 'RESEND_API_KEY not configured',
        sent_by: auth.user.id,
      });
      return jsonResponse({ success: false, error: 'RESEND_API_KEY not configured' }, 500);
    }

    try {
      const fromAddress = Deno.env.get('EMAIL_FROM') || 'SPMB <onboarding@resend.dev>';
      const resendResp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${resendApiKey}`,
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [normalizedTo],
          subject: finalSubject,
          html: finalHtml,
          text: finalText,
        }),
      });

      const rawText = await resendResp.text();
      let resendData: any = null;
      try {
        resendData = rawText ? JSON.parse(rawText) : {};
      } catch {
        resendData = { message: rawText || `HTTP ${resendResp.status}` };
      }

      if (!resendResp.ok) {
        const errMsg = resendData?.message || resendData?.error || JSON.stringify(resendData);
        await adminClient.from('email_logs').insert({
          recipient_email: normalizedTo,
          recipient_type: String(recipient_type),
          email_type: String(emailType),
          subject: finalSubject,
          status: 'failed',
          error_message: errMsg,
          sent_by: auth.user.id,
        });
        return jsonResponse({ success: false, error: errMsg }, 400);
      }

      await adminClient.from('email_logs').insert({
        recipient_email: normalizedTo,
        recipient_type: String(recipient_type),
        email_type: String(emailType),
        subject: finalSubject,
        status: 'sent',
        sent_by: auth.user.id,
        sent_at: new Date().toISOString(),
      });

      return jsonResponse({
        success: true,
        email_id: resendData?.id || null,
      });
    } catch (fetchErr) {
      const errMsg = fetchErr instanceof Error ? fetchErr.message : 'Failed to call Resend API';
      await adminClient.from('email_logs').insert({
        recipient_email: normalizedTo,
        recipient_type: String(recipient_type),
        email_type: String(emailType),
        subject: finalSubject,
        status: 'failed',
        error_message: errMsg,
        sent_by: auth.user.id,
      });
      return jsonResponse({ success: false, error: errMsg }, 502);
    }
  } catch (err) {
    console.error('send-email error:', err);
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Internal server error' },
      500
    );
  }
});
