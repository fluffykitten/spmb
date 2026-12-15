import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { getAdminClient, requireAuthenticatedUser } from '../_shared/auth.ts';

function formatPhoneNumber(phone: string, countryCode: string): string {
  let cleaned = phone.replace(/\D/g, '');
  if (cleaned.startsWith('0')) {
    cleaned = countryCode + cleaned.substring(1);
  } else if (!cleaned.startsWith(countryCode)) {
    cleaned = countryCode + cleaned;
  }
  return cleaned;
}

const STUDENT_ALLOWED_TEMPLATES = new Set([
  'registration_success',
  'application_submitted',
  'exam_submitted',
  'exam_submission_confirmation',
  'group_new_registration',
  'group_interview_scheduled',
]);

async function callFonnteSend(
  apiToken: string,
  params: Record<string, string>
): Promise<{ ok: boolean; errorMessage: string | null }> {
  try {
    const formData = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      formData.append(k, v);
    }

    const resp = await fetch('https://api.fonnte.com/send', {
      method: 'POST',
      headers: { Authorization: apiToken },
      body: formData,
    });

    const result = await resp.json().catch(() => ({
      status: false,
      reason: `Fonnte API HTTP ${resp.status}`,
    }));

    if (resp.ok && result.status !== false) {
      return { ok: true, errorMessage: null };
    }

    return {
      ok: false,
      errorMessage: result.reason || result.message || `Fonnte API error (HTTP ${resp.status})`,
    };
  } catch (err) {
    return {
      ok: false,
      errorMessage: err instanceof Error ? err.message : 'Failed to connect to Fonnte API',
    };
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const auth = await requireAuthenticatedUser(req);
    if (auth.error || !auth.user || !auth.profile) {
      return jsonResponse({ error: auth.error }, auth.status);
    }

    const adminClient = getAdminClient();
    const {
      mode = 'single',
      phone,
      groupId: overrideGroupId,
      templateKey,
      variables,
      applicantId,
      message,
      recipientName,
      token: overrideToken,
    } = await req.json();

    const isAdmin = auth.profile.role === 'admin';

    const { data: configRows, error: configError } = await adminClient
      .from('app_config')
      .select('key, value')
      .in('key', [
        'fonnte_api_token',
        'fonnte_country_code',
        'fonnte_enabled',
        'fonnte_group_id',
        'fonnte_group_enabled',
      ]);

    if (configError) {
      return jsonResponse({ error: configError.message }, 500);
    }

    const configMap = new Map((configRows || []).map((c: { key: string; value: unknown }) => [c.key, c.value]));
    const fonnteEnabled = configMap.get('fonnte_enabled') === true || configMap.get('fonnte_enabled') === 'true';
    const fonnteGroupEnabled =
      configMap.get('fonnte_group_enabled') === true || configMap.get('fonnte_group_enabled') === 'true';
    const storedToken = configMap.get('fonnte_api_token');
    const fonnteToken = storedToken ? String(storedToken).replace(/^"+|"+$/g, '') : '';
    const countryCode = String(configMap.get('fonnte_country_code') || '62').replace(/^"+|"+$/g, '');
    const groupId = configMap.get('fonnte_group_id') ? String(configMap.get('fonnte_group_id')).replace(/^"+|"+$/g, '') : '';

    // Validate API token (admin-only, avoids browser CORS & token exposure)
    if (mode === 'validate') {
      if (!isAdmin) {
        return jsonResponse({ error: 'Forbidden: admin access required' }, 403);
      }
      const tokenToValidate = (overrideToken ? String(overrideToken) : fonnteToken).trim();
      if (!tokenToValidate) {
        return jsonResponse({ success: false, error: 'Fonnte API token is not configured' }, 400);
      }

      try {
        const formData = new URLSearchParams();
        formData.append('target', `${countryCode}8123456789`);

        const resp = await fetch('https://api.fonnte.com/validate', {
          method: 'POST',
          headers: { Authorization: tokenToValidate },
          body: formData,
        });
        const result = await resp.json().catch(() => ({ status: false, reason: 'Invalid JSON response from Fonnte' }));

        if (resp.ok && result.status !== false) {
          return jsonResponse({ success: true, message: 'Connection successful! Your API token is valid.' });
        }
        return jsonResponse({
          success: false,
          error: result.reason || result.message || 'Invalid API token or connection failed',
        });
      } catch (err) {
        return jsonResponse(
          { success: false, error: err instanceof Error ? err.message : 'Failed to connect to Fonnte API' },
          502
        );
      }
    }

    // Fetch WhatsApp groups from Fonnte (admin-only)
    if (mode === 'get_groups') {
      if (!isAdmin) {
        return jsonResponse({ error: 'Forbidden: admin access required' }, 403);
      }
      const tokenToUse = (overrideToken ? String(overrideToken) : fonnteToken).trim();
      if (!tokenToUse) {
        return jsonResponse({ success: false, error: 'Fonnte API token is not configured', groups: [] }, 400);
      }

      try {
        // Refresh Fonnte's cached group list (best-effort)
        await fetch('https://api.fonnte.com/fetch-group', {
          method: 'POST',
          headers: { Authorization: tokenToUse },
        }).catch(() => null);

        const resp = await fetch('https://api.fonnte.com/get-whatsapp-group', {
          method: 'POST',
          headers: { Authorization: tokenToUse },
        });
        const result = await resp.json().catch(() => ({ status: false, reason: 'Invalid JSON response from Fonnte' }));

        if (!resp.ok || result.status === false) {
          return jsonResponse({
            success: false,
            groups: [],
            error: result.reason || result.message || 'Gagal mengambil daftar grup dari Fonnte',
          });
        }

        const rawList = Array.isArray(result.data)
          ? result.data
          : Array.isArray(result.groups)
          ? result.groups
          : [];
        const groups = rawList
          .filter((g: any) => g && (g.id || g.group_id))
          .map((g: any) => ({
            id: String(g.id || g.group_id),
            name: String(g.name || g.subject || g.id || g.group_id),
          }));

        return jsonResponse({ success: true, groups });
      } catch (err) {
        return jsonResponse(
          { success: false, groups: [], error: err instanceof Error ? err.message : 'Failed to connect to Fonnte API' },
          502
        );
      }
    }

    if (!isAdmin && (!templateKey || !STUDENT_ALLOWED_TEMPLATES.has(templateKey))) {
      return jsonResponse({ error: 'Forbidden: template not permitted for non-admin users' }, 403);
    }

    if (mode === 'group') {
      const effectiveGroupId = isAdmin && overrideGroupId
        ? String(overrideGroupId).trim()
        : groupId.trim();

      if (!isAdmin && (!fonnteEnabled || !fonnteGroupEnabled)) {
        return jsonResponse({ success: false, message: 'Group notifications are disabled' });
      }
      if (isAdmin && !overrideGroupId && (!fonnteEnabled || !fonnteGroupEnabled)) {
        return jsonResponse({ success: false, message: 'Group notifications are disabled' });
      }
      if (!fonnteToken || !effectiveGroupId) {
        return jsonResponse({ error: 'WhatsApp API or group ID not configured' }, 500);
      }
      if (!effectiveGroupId.endsWith('@g.us')) {
        return jsonResponse({ error: 'Invalid WhatsApp Group ID format (must end with @g.us)' }, 400);
      }

      // Rate-limit student-triggered group notifications (60s cooldown per user)
      if (!isAdmin) {
        const sixtySecondsAgo = new Date(Date.now() - 60_000).toISOString();
        const { count: recentCount } = await adminClient
          .from('whatsapp_logs')
          .select('id', { count: 'exact', head: true })
          .eq('sent_by', auth.user.id)
          .eq('recipient_name', 'GROUP')
          .gte('created_at', sixtySecondsAgo);

        if ((recentCount ?? 0) > 0) {
          return jsonResponse({ error: 'Too many group notifications. Please wait a moment.' }, 429);
        }
      }

      const safeVariables: Record<string, unknown> = { ...(variables || {}) };
      if (!isAdmin && auth.profile.full_name) {
        safeVariables.nama_lengkap = auth.profile.full_name;
      }

      let messageBody = isAdmin && message ? String(message) : '';
      if (templateKey && !messageBody) {
        const { data: tpl, error: tplErr } = await adminClient
          .from('whatsapp_templates')
          .select('*')
          .eq('template_key', templateKey)
          .eq('is_active', true)
          .maybeSingle();

        if (tplErr || !tpl) {
          return jsonResponse({ error: `Template '${templateKey}' not found or inactive` }, 404);
        }

        messageBody = String(tpl.message_body);
        for (const [key, val] of Object.entries(safeVariables)) {
          messageBody = messageBody.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), String(val ?? ''));
        }
      }

      if (!messageBody) {
        return jsonResponse({ error: 'No message content provided' }, 400);
      }

      const logId = crypto.randomUUID();
      await adminClient.from('whatsapp_logs').insert({
        id: logId,
        recipient_phone: effectiveGroupId,
        recipient_name: 'GROUP',
        message_type: templateKey || 'group_message',
        message_body: messageBody,
        status: 'pending',
        applicant_id: applicantId || null,
        sent_by: auth.user.id,
      });

      const sendResult = await callFonnteSend(fonnteToken, {
        target: effectiveGroupId,
        message: messageBody,
      });

      if (sendResult.ok) {
        await adminClient
          .from('whatsapp_logs')
          .update({ status: 'sent', sent_at: new Date().toISOString() })
          .eq('id', logId);
        return jsonResponse({ success: true, message: 'Group notification sent successfully' });
      }

      await adminClient
        .from('whatsapp_logs')
        .update({ status: 'failed', error_message: sendResult.errorMessage })
        .eq('id', logId);
      return jsonResponse({ success: false, error: sendResult.errorMessage }, 500);
    }

    // Single message mode
    const effectiveToken = isAdmin && overrideToken ? String(overrideToken).trim() : fonnteToken;
    if (!fonnteEnabled && !(isAdmin && overrideToken)) {
      return jsonResponse({ success: false, message: 'WhatsApp notifications are disabled' });
    }

    if (!effectiveToken) {
      return jsonResponse({ error: 'WhatsApp API not configured' }, 500);
    }

    // Rate-limit student-triggered single notifications (30s cooldown per user)
    if (!isAdmin) {
      const thirtySecondsAgo = new Date(Date.now() - 30_000).toISOString();
      const { count: recentSingleCount } = await adminClient
        .from('whatsapp_logs')
        .select('id', { count: 'exact', head: true })
        .eq('sent_by', auth.user.id)
        .neq('recipient_name', 'GROUP')
        .gte('created_at', thirtySecondsAgo);

      if ((recentSingleCount ?? 0) > 0) {
        return jsonResponse({ error: 'Too many WhatsApp requests. Please wait a moment.' }, 429);
      }
    }

    // Non-admins can only send notifications to their own registered phone number
    const effectivePhone = isAdmin
      ? phone
      : auth.profile.phone_number || auth.profile.phone;

    if (!effectivePhone) {
      return jsonResponse({ error: 'Missing required phone number' }, 400);
    }

    let messageBody = isAdmin && message ? String(message) : '';
    if (!messageBody) {
      if (!templateKey) {
        return jsonResponse({ error: 'Missing required fields: templateKey' }, 400);
      }

      const { data: tpl, error: tplErr } = await adminClient
        .from('whatsapp_templates')
        .select('*')
        .eq('template_key', templateKey)
        .eq('is_active', true)
        .maybeSingle();

      if (tplErr || !tpl) {
        return jsonResponse({ error: `Template '${templateKey}' not found or inactive` }, 404);
      }

      messageBody = String(tpl.message_body);
      for (const [key, val] of Object.entries(variables || {})) {
        messageBody = messageBody.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), String(val ?? ''));
      }
    }

    const formattedPhone = formatPhoneNumber(String(effectivePhone), countryCode);
    const logId = crypto.randomUUID();

    await adminClient.from('whatsapp_logs').insert({
      id: logId,
      recipient_phone: formattedPhone,
      recipient_name: String(recipientName || variables?.nama_lengkap || variables?.full_name || auth.profile.full_name || 'Unknown'),
      message_type: templateKey || 'custom_message',
      message_body: messageBody,
      status: 'pending',
      applicant_id: applicantId || null,
      sent_by: auth.user.id,
    });

    const sendResult = await callFonnteSend(effectiveToken, {
      target: formattedPhone,
      message: messageBody,
      countryCode,
    });

    if (sendResult.ok) {
      await adminClient
        .from('whatsapp_logs')
        .update({ status: 'sent', sent_at: new Date().toISOString() })
        .eq('id', logId);
      return jsonResponse({ success: true, message: 'WhatsApp notification sent successfully' });
    }

    await adminClient
      .from('whatsapp_logs')
      .update({ status: 'failed', error_message: sendResult.errorMessage })
      .eq('id', logId);
    return jsonResponse({ success: false, error: sendResult.errorMessage }, 500);
  } catch (err) {
    console.error('send-whatsapp error:', err);
    return jsonResponse({ error: err instanceof Error ? err.message : 'Internal server error' }, 500);
  }
});
