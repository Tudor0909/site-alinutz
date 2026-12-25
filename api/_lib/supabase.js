const { createClient } = require('@supabase/supabase-js');

function getSupabasePublicConfig() {
  const url = process.env.SUPABASE_URL || '';
  const anonKey = process.env.SUPABASE_ANON_KEY || '';
  return {
    configured: Boolean(url && anonKey),
    url,
    anonKey,
  };
}

function getSupabaseAdmin() {
  const url = process.env.SUPABASE_URL || '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!url || !serviceRoleKey) {
    return null;
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function getSupabaseAnon() {
  const { configured, url, anonKey } = getSupabasePublicConfig();
  if (!configured) {
    return null;
  }

  return createClient(url, anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

async function verifyAdminRequest(req) {
  const supabaseAdmin = getSupabaseAdmin();
  if (!supabaseAdmin) {
    return { ok: false, status: 503, error: 'Supabase nu este configurat pe server.' };
  }

  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return { ok: false, status: 401, error: 'Autentificare necesară.' };
  }

  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data || !data.user) {
    return { ok: false, status: 401, error: 'Sesiune expirată sau invalidă.' };
  }

  const user = data.user;
  const userEmail = (user.email || '').toLowerCase();
  const allowedEmails = (process.env.ADMIN_EMAILS || 'alinutzservice@gmail.com')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

  if (allowedEmails.includes(userEmail)) {
    return { ok: true, user, supabaseAdmin };
  }

  const { data: adminRow } = await supabaseAdmin
    .from('admin_users')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!adminRow) {
    return { ok: false, status: 403, error: 'Contul nu are drepturi de administrator.' };
  }

  return { ok: true, user, supabaseAdmin };
}

module.exports = {
  getSupabasePublicConfig,
  getSupabaseAdmin,
  getSupabaseAnon,
  verifyAdminRequest,
};
