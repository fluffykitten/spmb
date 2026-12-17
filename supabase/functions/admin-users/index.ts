import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { getAdminClient, requireAdminUser } from '../_shared/auth.ts';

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
    const body = await req.json();
    const { action } = body;

    if (action === 'create') {
      const { email, password, full_name, role, phone } = body;
      if (!email || !password || !full_name) {
        return jsonResponse({ error: 'Email, password, and full_name are required' }, 400);
      }
      if (String(password).length < 6) {
        return jsonResponse({ error: 'Password must be at least 6 characters' }, 400);
      }

      const normalizedEmail = String(email).trim().toLowerCase();
      const targetRole = role === 'admin' ? 'admin' : 'student';

      const { data: created, error: createError } = await adminClient.auth.admin.createUser({
        email: normalizedEmail,
        password: String(password),
        email_confirm: true,
        user_metadata: {
          full_name: String(full_name).trim(),
          phone_number: phone ? String(phone).trim() : null,
        },
      });

      if (createError || !created.user) {
        return jsonResponse({ error: createError?.message || 'Failed to create user' }, 400);
      }

      const { error: profileError } = await adminClient
        .from('profiles')
        .upsert(
          {
            user_id: created.user.id,
            role: targetRole,
            full_name: String(full_name).trim(),
            email: normalizedEmail,
            phone: phone ? String(phone).trim() : null,
            phone_number: phone ? String(phone).trim() : null,
            is_active: true,
          },
          { onConflict: 'user_id' }
        );

      if (profileError) {
        await adminClient.auth.admin.deleteUser(created.user.id);
        return jsonResponse({ error: profileError.message }, 500);
      }

      await adminClient.from('audit_logs').insert({
        user_id: auth.user.id,
        action: 'user_create',
        target_user_id: created.user.id,
        details: { email: normalizedEmail, role: targetRole },
      });

      return jsonResponse(
        {
          success: true,
          user_id: created.user.id,
          email: normalizedEmail,
          full_name: String(full_name).trim(),
          role: targetRole,
        },
        201
      );
    }

    if (action === 'delete') {
      const { target_user_id } = body;
      if (!target_user_id) {
        return jsonResponse({ error: 'target_user_id is required' }, 400);
      }
      if (target_user_id === auth.user.id) {
        return jsonResponse({ error: 'Cannot delete yourself' }, 400);
      }

      const { data: targetProfile } = await adminClient
        .from('profiles')
        .select('email')
        .eq('user_id', target_user_id)
        .maybeSingle();

      const { error: deleteError } = await adminClient.auth.admin.deleteUser(target_user_id);
      if (deleteError) {
        return jsonResponse({ error: deleteError.message }, 400);
      }

      await adminClient.from('audit_logs').insert({
        user_id: auth.user.id,
        action: 'user_delete',
        target_user_id,
        details: { email: targetProfile?.email, deleted_at: new Date().toISOString() },
      });

      return jsonResponse({ success: true });
    }

    if (action === 'reset_password') {
      const { target_user_id, new_password } = body;
      if (!target_user_id) {
        return jsonResponse({ error: 'target_user_id is required' }, 400);
      }
      if (target_user_id === auth.user.id) {
        return jsonResponse({ error: 'Cannot reset your own password' }, 400);
      }
      if (new_password && String(new_password).length < 6) {
        return jsonResponse({ error: 'Password must be at least 6 characters' }, 400);
      }

      const bytes = new Uint8Array(6);
      crypto.getRandomValues(bytes);
      const generated = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      const passwordToUse = new_password ? String(new_password) : generated;

      const { error: updateError } = await adminClient.auth.admin.updateUserById(target_user_id, {
        password: passwordToUse,
      });

      if (updateError) {
        return jsonResponse({ error: updateError.message }, 400);
      }

      await adminClient.from('audit_logs').insert({
        user_id: auth.user.id,
        action: 'password_reset',
        target_user_id,
        details: { reset_at: new Date().toISOString() },
      });

      return jsonResponse({ success: true, new_password: passwordToUse });
    }

    if (action === 'set_ban') {
      const { target_user_id, is_active } = body;
      if (!target_user_id) {
        return jsonResponse({ error: 'target_user_id is required' }, 400);
      }
      if (target_user_id === auth.user.id) {
        return jsonResponse({ error: 'Cannot change ban status for yourself' }, 400);
      }

      const activeFlag = Boolean(is_active);
      const { error: banError } = await adminClient.auth.admin.updateUserById(target_user_id, {
        ban_duration: activeFlag ? 'none' : '876000h',
      });

      if (banError) {
        return jsonResponse({ error: banError.message }, 400);
      }

      return jsonResponse({ success: true, is_active: activeFlag });
    }

    return jsonResponse({ error: 'Invalid action' }, 400);
  } catch (err) {
    console.error('admin-users error:', err);
    return jsonResponse({ error: err instanceof Error ? err.message : 'Internal server error' }, 500);
  }
});
