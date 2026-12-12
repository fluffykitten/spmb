import { createClient } from 'jsr:@supabase/supabase-js@2';

export function getAdminClient() {
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function requireAuthenticatedUser(req: Request) {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return { user: null, profile: null, error: 'Missing Authorization header', status: 401 };
  }

  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: { user }, error: userError } = await userClient.auth.getUser();
  if (userError || !user) {
    return { user: null, profile: null, error: 'Invalid or expired token', status: 401 };
  }

  const adminClient = getAdminClient();
  const { data: profile, error: profileError } = await adminClient
    .from('profiles')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  if (profileError || !profile) {
    return { user: null, profile: null, error: 'Profile not found', status: 403 };
  }

  if (profile.is_active === false) {
    return { user: null, profile: null, error: 'Account is deactivated', status: 403 };
  }

  return { user, profile, error: null, status: 200 };
}

export async function requireAdminUser(req: Request) {
  const auth = await requireAuthenticatedUser(req);
  if (auth.error) return auth;
  if (auth.profile?.role !== 'admin') {
    return { user: null, profile: null, error: 'Forbidden: admin access required', status: 403 };
  }
  return auth;
}
