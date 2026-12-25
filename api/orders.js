const { Resend } = require('resend');
const { escapeHtml, normalizeText, isValidEmail, getRequestBody } = require('./_lib/http');
const { getSupabaseAdmin } = require('./_lib/supabase');

const CONTACT_EMAIL_TO = process.env.CONTACT_EMAIL_TO || 'alinutzservice@gmail.com';
const RESEND_FROM = process.env.RESEND_FROM || 'Alinutz Service <onboarding@resend.dev>';
const recipients = CONTACT_EMAIL_TO.split(',').map((email) => email.trim()).filter(Boolean);

function generateOrderCode() {
  const now = new Date();
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `ALN-${datePart}-${randPart}`;
}

function normalizePhone(phone = '') {
  return String(phone).replace(/[^\d+]/g, '');
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const body = getRequestBody(req);
  if (!body) {
    return res.status(400).json({ success: false, error: 'Cererea trimisă nu este validă.' });
  }

  const nume = normalizeText(body.nume);
  const telefon = normalizeText(body.telefon);
  const email = normalizeText(body.email).toLowerCase();
  const productId = normalizeText(body.productId) || null;
  const productTitle = normalizeText(body.productTitle);
  const deliveryMethod = normalizeText(body.deliveryMethod) || 'Ridicare din service';
  const notes = normalizeText(body.mesaj || body.notes);

  if (!nume || !telefon || !email || !productTitle) {
    return res.status(400).json({
      success: false,
      error: 'Numele, telefonul, emailul și produsul sunt obligatorii.',
    });
  }

  if (!isValidEmail(email)) {
    return res.status(400).json({
      success: false,
      error: 'Adresa de email nu este validă.',
    });
  }

  const orderCode = generateOrderCode();
  const supabaseAdmin = getSupabaseAdmin();
  let savedToDb = false;
  let resolvedPrice = Number.isFinite(Number(body.productPrice)) ? Number(body.productPrice) : null;
  let resolvedTitle = productTitle;

  if (supabaseAdmin) {
    try {
      if (productId) {
        const { data: prod } = await supabaseAdmin
          .from('products')
          .select('id, title, price_lei, status')
          .eq('id', productId)
          .maybeSingle();

        if (prod) {
          if (prod.status === 'sold') {
            return res.status(409).json({
              success: false,
              error: 'Acest produs a fost deja vândut.',
            });
          }
          resolvedTitle = prod.title;
          resolvedPrice = prod.price_lei;
        }
      }

      const cleanPhone = normalizePhone(telefon);
      let clientId = null;

      if (cleanPhone) {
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
        const { data: createdClient } = await supabaseAdmin
          .from('clients')
          .insert({
            name: nume,
            phone: cleanPhone || telefon,
            email,
            device_history: `Comandă produs: ${resolvedTitle}`,
          })
          .select('id')
          .single();

        if (createdClient) {
          clientId = createdClient.id;
        }
      }

      const { error: orderErr } = await supabaseAdmin.from('orders').insert({
        order_code: orderCode,
        product_id: productId,
        product_title: resolvedTitle,
        product_price_lei: resolvedPrice,
        client_id: clientId,
        client_name: nume,
        client_phone: telefon,
        client_email: email,
        delivery_method: deliveryMethod,
        notes,
        status: 'noua',
      });

      if (!orderErr) {
        savedToDb = true;
      }
    } catch (dbErr) {
      console.error('Order DB save warning:', dbErr.message);
    }
  }

  let emailSent = false;
  let clientEmailSent = false;
  const submittedAt = new Intl.DateTimeFormat('ro-RO', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/Bucharest',
  }).format(new Date());

  if (process.env.RESEND_API_KEY) {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const priceLabel = resolvedPrice !== null ? `${resolvedPrice} Lei` : 'De confirmat';

    try {
      const { error } = await resend.emails.send({
        from: RESEND_FROM,
        to: recipients,
        replyTo: email,
        subject: `Comandă nouă ${orderCode}: ${resolvedTitle} (${nume})`,
        html: `
          <div style="font-family: Arial, sans-serif; padding: 20px; color: #111827; max-width: 600px;">
            <h2 style="margin: 0 0 12px; color: #0ea5e9;">Comandă nouă pe site (${escapeHtml(orderCode)})</h2>
            <p style="margin: 0 0 16px; color: #4b5563;">Trimisă la ${escapeHtml(submittedAt)}</p>
            <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px;">
              <tr><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb;"><strong>Produs:</strong></td><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb;">${escapeHtml(resolvedTitle)}</td></tr>
              <tr><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb;"><strong>Preț:</strong></td><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb;">${escapeHtml(priceLabel)}</td></tr>
              <tr><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb;"><strong>Livrare:</strong></td><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb;">${escapeHtml(deliveryMethod)}</td></tr>
              <tr><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb;"><strong>Client:</strong></td><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb;">${escapeHtml(nume)}</td></tr>
              <tr><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb;"><strong>Telefon:</strong></td><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb;"><a href="tel:${escapeHtml(telefon)}">${escapeHtml(telefon)}</a></td></tr>
              <tr><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb;"><strong>Email:</strong></td><td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb;"><a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a></td></tr>
            </table>
            ${notes ? `<p><strong>Observații client:</strong></p><div style="white-space: pre-wrap; padding: 12px; background: #f3f4f6; border-radius: 8px;">${escapeHtml(notes)}</div>` : ''}
          </div>
        `,
      });

      if (!error) {
        emailSent = true;
      }

      if (process.env.RESEND_SEND_CLIENT_CONFIRMATION === 'true') {
        const { error: clientErr } = await resend.emails.send({
          from: RESEND_FROM,
          to: [email],
          subject: `Confirmare comandă ${orderCode} - Alinutz Service`,
          html: `
            <div style="font-family: Arial, sans-serif; padding: 20px; color: #111827; max-width: 600px;">
              <h2 style="margin: 0 0 12px;">Salut, ${escapeHtml(nume)}!</h2>
              <p>Am înregistrat cererea ta de comandă/rezervare cu codul <strong>${escapeHtml(orderCode)}</strong>.</p>
              <p><strong>Produs:</strong> ${escapeHtml(resolvedTitle)} (${escapeHtml(priceLabel)})</p>
              <p><strong>Metodă preferată:</strong> ${escapeHtml(deliveryMethod)}</p>
              <p style="margin-top: 16px;">Alinutz te va contacta telefonic sau pe WhatsApp în cel mai scurt timp pentru confirmare și detalii.</p>
              <p style="margin-top: 20px; color: #6b7280; font-size: 13px;">Alinutz Service · Tel: 0730 381 465 · Fântânele, Iași</p>
            </div>
          `,
        });

        if (!clientErr) {
          clientEmailSent = true;
        }
      }
    } catch (mailErr) {
      console.error('Order email error:', mailErr.message);
      if (!savedToDb) {
        return res.status(500).json({ success: false, error: 'Nu am putut trimite comanda prin email.' });
      }
    }
  } else if (!savedToDb) {
    return res.status(500).json({
      success: false,
      error: 'Serviciul de comenzi nu este configurat încă (lipsește RESEND_API_KEY / Supabase).',
    });
  }

  return res.status(200).json({
    success: true,
    orderCode,
    savedToDb,
    emailSent,
    clientEmailSent,
  });
};
