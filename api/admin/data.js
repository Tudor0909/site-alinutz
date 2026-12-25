const { verifyAdminRequest } = require('../_lib/supabase');
const { getRequestBody, normalizeText } = require('../_lib/http');

const VALID_RESOURCES = new Set(['overview', 'orders', 'clients', 'parts', 'part_intakes', 'products', 'upload-image', 'confirm-order-client', 'confirm-part-intake']);
const VALID_ORDER_STATUSES = new Set(['noua', 'contactat', 'in_lucru', 'finalizata', 'anulata']);
const VALID_PRODUCT_STATUSES = new Set(['available', 'reserved', 'sold', 'hidden']);

function sanitizeNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
}

module.exports = async (req, res) => {
  const auth = await verifyAdminRequest(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ success: false, error: auth.error });
  }

  const { supabaseAdmin } = auth;
  const resource = normalizeText(req.query?.resource || req.body?.resource || 'overview');

  if (!VALID_RESOURCES.has(resource)) {
    return res.status(400).json({ success: false, error: 'Resursă necunoscută.' });
  }

  try {
    if (req.method === 'GET') {
      if (resource === 'overview') {
        const [ordersRes, clientsRes, partsRes, productsRes] = await Promise.all([
          supabaseAdmin.from('orders').select('id, status, created_at').order('created_at', { ascending: false }),
          supabaseAdmin.from('clients').select('id'),
          supabaseAdmin.from('parts').select('id, stock_qty, min_stock'),
          supabaseAdmin.from('products').select('id, status'),
        ]);

        const orders = ordersRes.data || [];
        const parts = partsRes.data || [];
        const products = productsRes.data || [];

        return res.status(200).json({
          success: true,
          stats: {
            totalOrders: orders.length,
            newOrders: orders.filter((o) => o.status === 'noua').length,
            totalClients: (clientsRes.data || []).length,
            totalParts: parts.length,
            lowStockParts: parts.filter((p) => p.stock_qty <= p.min_stock).length,
            availableProducts: products.filter((p) => p.status === 'available').length,
          },
        });
      }

      const orderCol = resource === 'clients' || resource === 'parts' ? 'name' : 'created_at';
      const ascending = resource === 'clients' || resource === 'parts';
      const { data, error } = await supabaseAdmin
        .from(resource)
        .select('*')
        .order(orderCol, { ascending });

      if (error) {
        return res.status(500).json({ success: false, error: error.message });
      }

      return res.status(200).json({ success: true, items: data || [] });
    }

    const body = getRequestBody(req);
    if (!body) {
      return res.status(400).json({ success: false, error: 'Corp JSON invalid.' });
    }

    if (req.method === 'POST' && resource === 'upload-image') {
      const fileName = normalizeText(body.fileName || 'produs.webp').replace(/[^a-zA-Z0-9._-]/g, '_');
      const contentType = normalizeText(body.contentType || 'image/webp');
      const base64Data = normalizeText(body.base64Data);

      if (!base64Data) {
        return res.status(400).json({ success: false, error: 'Lipsește imaginea.' });
      }

      const rawBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
      const buffer = Buffer.from(rawBase64, 'base64');
      if (buffer.length > 4 * 1024 * 1024) {
        return res.status(400).json({ success: false, error: 'Imaginea depășește 4 MB.' });
      }

      const path = `${Date.now()}-${fileName}`;
      const { error: uploadErr } = await supabaseAdmin.storage
        .from('product-images')
        .upload(path, buffer, { contentType, upsert: false });

      if (uploadErr) {
        return res.status(500).json({ success: false, error: uploadErr.message });
      }

      const { data: pub } = supabaseAdmin.storage.from('product-images').getPublicUrl(path);
      return res.status(200).json({ success: true, url: pub.publicUrl });
    }

    if (req.method === 'POST' && resource === 'confirm-order-client') {
      const orderId = normalizeText(body.orderId);
      if (!orderId) return res.status(400).json({ success: false, error: 'Lipsește ID-ul comenzii.' });

      const { data: order, error: ordErr } = await supabaseAdmin
        .from('orders')
        .select('*')
        .eq('id', orderId)
        .single();

      if (ordErr || !order) {
        return res.status(404).json({ success: false, error: 'Comanda nu a fost găsită.' });
      }

      const cleanPhone = String(order.client_phone || '').replace(/[^\d+]/g, '') || order.client_phone;
      let clientId = order.client_id;

      if (!clientId && cleanPhone) {
        const { data: existingClient } = await supabaseAdmin
          .from('clients')
          .select('id')
          .eq('phone', cleanPhone)
          .maybeSingle();

        if (existingClient) {
          clientId = existingClient.id;
        }
      }

      if (!clientId) {
        const { data: newClient, error: cliErr } = await supabaseAdmin
          .from('clients')
          .insert({
            name: order.client_name,
            phone: cleanPhone,
            email: order.client_email || '',
            device_history: `Comandă ${order.order_code}: ${order.product_title}`,
            notes: order.notes || '',
          })
          .select('id')
          .single();

        if (cliErr) return res.status(500).json({ success: false, error: cliErr.message });
        clientId = newClient.id;
      }

      const nextStatus = order.status === 'noua' ? 'contactat' : order.status;
      const { data: updatedOrder, error: updErr } = await supabaseAdmin
        .from('orders')
        .update({ client_id: clientId, status: nextStatus })
        .eq('id', orderId)
        .select('*')
        .single();

      if (updErr) return res.status(500).json({ success: false, error: updErr.message });
      return res.status(200).json({ success: true, order: updatedOrder, clientId });
    }

    if (req.method === 'POST' && resource === 'confirm-part-intake') {
      const intakeId = normalizeText(body.intakeId);
      if (!intakeId) return res.status(400).json({ success: false, error: 'Lipsește ID-ul recepției.' });

      const { data: intake, error: intErr } = await supabaseAdmin
        .from('part_intakes')
        .select('*')
        .eq('id', intakeId)
        .single();

      if (intErr || !intake) {
        return res.status(404).json({ success: false, error: 'Recepția nu a fost găsită.' });
      }
      if (intake.status === 'confirmed') {
        return res.status(200).json({ success: true, alreadyConfirmed: true });
      }

      const items = Array.isArray(intake.items) ? intake.items : [];
      for (const item of items) {
        const itemName = normalizeText(item.name);
        if (!itemName) continue;
        const qty = Math.max(1, Math.round(sanitizeNumber(item.qty, 1)));
        const buyPrice = sanitizeNumber(item.buy_price_lei, 0);

        const { data: existingPart } = await supabaseAdmin
          .from('parts')
          .select('id, stock_qty')
          .ilike('name', itemName)
          .maybeSingle();

        if (existingPart) {
          const patch = { stock_qty: existingPart.stock_qty + qty };
          if (buyPrice > 0) patch.buy_price_lei = buyPrice;
          await supabaseAdmin.from('parts').update(patch).eq('id', existingPart.id);
        } else {
          await supabaseAdmin.from('parts').insert({
            name: itemName,
            brand: normalizeText(item.brand || ''),
            compatible_model: normalizeText(item.compatible_model || ''),
            supplier: normalizeText(intake.supplier || ''),
            buy_price_lei: buyPrice,
            install_price_lei: 0,
            stock_qty: qty,
            min_stock: 2,
          });
        }
      }

      await supabaseAdmin.from('part_intakes').update({ status: 'confirmed' }).eq('id', intakeId);
      return res.status(200).json({ success: true, addedCount: items.length });
    }

    if (req.method === 'POST') {
      if (resource === 'parts') {
        const name = normalizeText(body.name);
        if (!name) return res.status(400).json({ success: false, error: 'Numele piesei este obligatoriu.' });

        const { data, error } = await supabaseAdmin
          .from('parts')
          .insert({
            name,
            brand: normalizeText(body.brand),
            compatible_model: normalizeText(body.compatible_model),
            supplier: normalizeText(body.supplier),
            buy_price_lei: sanitizeNumber(body.buy_price_lei),
            install_price_lei: sanitizeNumber(body.install_price_lei),
            stock_qty: Math.round(sanitizeNumber(body.stock_qty)),
            min_stock: Math.round(sanitizeNumber(body.min_stock, 2)),
            image_url: normalizeText(body.image_url),
            notes: normalizeText(body.notes),
          })
          .select('*')
          .single();

        if (error) return res.status(500).json({ success: false, error: error.message });
        return res.status(201).json({ success: true, item: data });
      }

      if (resource === 'clients') {
        const name = normalizeText(body.name);
        const phone = normalizeText(body.phone);
        if (!name || !phone) {
          return res.status(400).json({ success: false, error: 'Numele și telefonul sunt obligatorii.' });
        }

        const { data, error } = await supabaseAdmin
          .from('clients')
          .insert({
            name,
            phone,
            email: normalizeText(body.email).toLowerCase(),
            device_history: normalizeText(body.device_history),
            notes: normalizeText(body.notes),
          })
          .select('*')
          .single();

        if (error) return res.status(500).json({ success: false, error: error.message });
        return res.status(201).json({ success: true, item: data });
      }

      if (resource === 'products') {
        const title = normalizeText(body.title);
        if (!title) return res.status(400).json({ success: false, error: 'Titlul produsului este obligatoriu.' });

        const status = VALID_PRODUCT_STATUSES.has(body.status) ? body.status : 'available';
        const { data, error } = await supabaseAdmin
          .from('products')
          .insert({
            title,
            category: normalizeText(body.category || 'Telefon'),
            condition: normalizeText(body.condition || 'Refurbished'),
            price_lei: sanitizeNumber(body.price_lei),
            warranty: normalizeText(body.warranty || '6 luni garanție'),
            specs: normalizeText(body.specs),
            description: normalizeText(body.description),
            image_url: normalizeText(body.image_url),
            status,
          })
          .select('*')
          .single();

        if (error) return res.status(500).json({ success: false, error: error.message });
        return res.status(201).json({ success: true, item: data });
      }
    }

    if (req.method === 'PATCH') {
      const id = normalizeText(body.id);
      if (!id) return res.status(400).json({ success: false, error: 'Lipsește ID-ul.' });

      let patch = {};
      if (resource === 'orders') {
        if (body.status && VALID_ORDER_STATUSES.has(body.status)) patch.status = body.status;
        if (body.notes !== undefined) patch.notes = normalizeText(body.notes);
      } else if (resource === 'parts') {
        if (body.name !== undefined) patch.name = normalizeText(body.name);
        if (body.brand !== undefined) patch.brand = normalizeText(body.brand);
        if (body.compatible_model !== undefined) patch.compatible_model = normalizeText(body.compatible_model);
        if (body.supplier !== undefined) patch.supplier = normalizeText(body.supplier);
        if (body.buy_price_lei !== undefined) patch.buy_price_lei = sanitizeNumber(body.buy_price_lei);
        if (body.install_price_lei !== undefined) patch.install_price_lei = sanitizeNumber(body.install_price_lei);
        if (body.stock_qty !== undefined) patch.stock_qty = Math.round(sanitizeNumber(body.stock_qty));
        if (body.min_stock !== undefined) patch.min_stock = Math.round(sanitizeNumber(body.min_stock));
        if (body.image_url !== undefined) patch.image_url = normalizeText(body.image_url);
        if (body.notes !== undefined) patch.notes = normalizeText(body.notes);
      } else if (resource === 'clients') {
        if (body.name !== undefined) patch.name = normalizeText(body.name);
        if (body.phone !== undefined) patch.phone = normalizeText(body.phone);
        if (body.email !== undefined) patch.email = normalizeText(body.email).toLowerCase();
        if (body.device_history !== undefined) patch.device_history = normalizeText(body.device_history);
        if (body.notes !== undefined) patch.notes = normalizeText(body.notes);
      } else if (resource === 'products') {
        if (body.title !== undefined) patch.title = normalizeText(body.title);
        if (body.category !== undefined) patch.category = normalizeText(body.category);
        if (body.condition !== undefined) patch.condition = normalizeText(body.condition);
        if (body.price_lei !== undefined) patch.price_lei = sanitizeNumber(body.price_lei);
        if (body.warranty !== undefined) patch.warranty = normalizeText(body.warranty);
        if (body.specs !== undefined) patch.specs = normalizeText(body.specs);
        if (body.description !== undefined) patch.description = normalizeText(body.description);
        if (body.image_url !== undefined) patch.image_url = normalizeText(body.image_url);
        if (body.status && VALID_PRODUCT_STATUSES.has(body.status)) patch.status = body.status;
      }

      const { data, error } = await supabaseAdmin
        .from(resource)
        .update(patch)
        .eq('id', id)
        .select('*')
        .single();

      if (error) return res.status(500).json({ success: false, error: error.message });
      return res.status(200).json({ success: true, item: data });
    }

    if (req.method === 'DELETE') {
      const id = normalizeText(req.query?.id || body.id);
      if (!id) return res.status(400).json({ success: false, error: 'Lipsește ID-ul.' });

      const { error } = await supabaseAdmin.from(resource).delete().eq('id', id);
      if (error) return res.status(500).json({ success: false, error: error.message });
      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ error: 'Method Not Allowed' });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
};
