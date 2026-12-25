const { getSupabasePublicConfig } = require('./_lib/supabase');

module.exports = async (req, res) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const config = getSupabasePublicConfig();
  return res.status(200).json({
    supabaseConfigured: config.configured,
    supabaseUrl: config.url,
    supabaseAnonKey: config.anonKey,
  });
};
