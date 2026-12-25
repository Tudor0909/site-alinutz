const { getSupabaseAnon, getSupabaseAdmin } = require('./_lib/supabase');

module.exports = async (req, res) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const supabase = getSupabaseAnon() || getSupabaseAdmin();
  if (!supabase) {
    return res.status(200).json({
      configured: false,
      products: [],
    });
  }

  try {
    const { data, error } = await supabase
      .from('products')
      .select('id, title, category, condition, price_lei, warranty, specs, description, image_url, status, created_at')
      .in('status', ['available', 'reserved', 'sold'])
      .order('created_at', { ascending: false });

    if (error) {
      return res.status(500).json({ configured: true, error: error.message, products: [] });
    }

    const statusOrder = { available: 0, reserved: 1, sold: 2 };
    const sorted = (data || []).sort((a, b) => {
      const diff = (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9);
      if (diff !== 0) return diff;
      return new Date(b.created_at) - new Date(a.created_at);
    });

    return res.status(200).json({
      configured: true,
      products: sorted,
    });
  } catch (err) {
    return res.status(500).json({ configured: true, error: err.message, products: [] });
  }
};
