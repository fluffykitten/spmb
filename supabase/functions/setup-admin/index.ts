import { corsHeaders, jsonResponse } from '../_shared/cors.ts';
import { getAdminClient } from '../_shared/auth.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const adminClient = getAdminClient();

    // Ensure no admin exists yet
    const { data: existingAdmins, error: checkError } = await adminClient
      .from('profiles')
      .select('id')
      .eq('role', 'admin')
      .limit(1);

    if (checkError) {
      return jsonResponse({ error: checkError.message }, 500);
    }

    if (existingAdmins && existingAdmins.length > 0) {
      return jsonResponse({ error: 'Setup already completed' }, 403);
    }

    const { fullName, email, password } = await req.json();
    if (!fullName || !email || !password) {
      return jsonResponse({ error: 'Full name, email, and password are required' }, 400);
    }

    if (String(password).length < 6) {
      return jsonResponse({ error: 'Password must be at least 6 characters' }, 400);
    }

    const normalizedEmail = String(email).trim().toLowerCase();

    const { data: created, error: createError } = await adminClient.auth.admin.createUser({
      email: normalizedEmail,
      password: String(password),
      email_confirm: true,
      user_metadata: { full_name: String(fullName).trim() },
    });

    if (createError || !created.user) {
      return jsonResponse({ error: createError?.message || 'Failed to create admin user' }, 400);
    }

    // Ensure profile row exists and has role='admin'
    const { error: profileError } = await adminClient
      .from('profiles')
      .upsert(
        {
          user_id: created.user.id,
          role: 'admin',
          full_name: String(fullName).trim(),
          email: normalizedEmail,
          is_active: true,
        },
        { onConflict: 'user_id' }
      );

    if (profileError) {
      await adminClient.auth.admin.deleteUser(created.user.id);
      return jsonResponse({ error: profileError.message }, 500);
    }

    return jsonResponse({ success: true, message: 'Super admin created successfully' }, 201);
  } catch (err) {
    console.error('setup-admin error:', err);
    return jsonResponse({ error: err instanceof Error ? err.message : 'Internal server error' }, 500);
  }
});
