const { Resend } = require('resend');
const { escapeHtml, normalizeText, isValidEmail, getRequestBody } = require('./_lib/http');
const { renderBrandedEmail } = require('./_lib/emailTemplate');
const { getSupabaseAdmin } = require('./_lib/supabase');

const CONTACT_EMAIL_TO = process.env.CONTACT_EMAIL_TO || 'alinutzservice@gmail.com';
const RESEND_FROM = process.env.RESEND_FROM || 'Alinutz Service <contact@alinutzservice.ro>';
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
  const orderType = normalizeText(body.orderType) === 'repair' ? 'repair' : 'product';
  const productId = normalizeText(body.productId) || null;
  const productTitle = normalizeText(body.productTitle);
  const deliveryMethod = normalizeText(body.deliveryMethod) || 'Ridicare din service';
  const notes = normalizeText(body.mesaj || body.notes);

  if (!nume || !telefon || !email || !productTitle || !notes) {
    return res.status(400).json({
      success: false,
      error: 'Toate câmpurile sunt obligatorii.',
    });
  }

  if (!isValidEmail(email)) {
    return res.status(400).json({
      success: false,
      error: 'Adresa de email nu este validă.',
    });
  }

  let orderCode = generateOrderCode();
  const supabaseAdmin = getSupabaseAdmin();
  let savedToDb = false;
  let resolvedPrice = Number.isFinite(Number(body.productPrice)) ? Number(body.productPrice) : null;
  let resolvedTitle = productTitle;

  if (supabaseAdmin) {
    try {
      const { count } = await supabaseAdmin.from('orders').select('id', { count: 'exact', head: true });
      if (typeof count === 'number') {
        orderCode = `ALN-${1001 + count}`;
      }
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

      const { error: orderErr } = await supabaseAdmin.from('orders').insert({
        order_code: orderCode,
        product_id: productId,
        product_title: resolvedTitle,
        product_price_lei: resolvedPrice,
        client_id: null,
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
    const priceLabel = resolvedPrice !== null ? `${resolvedPrice} Lei` : (orderType === 'repair' ? 'Se confirmă după evaluare' : 'De confirmat');
    const isRepair = orderType === 'repair';
    const subjectLine = isRepair
      ? `Comandă reparație ${orderCode}: ${resolvedTitle} (${nume})`
      : `Comandă nouă ${orderCode}: ${resolvedTitle} (${nume})`;
    const headingLine = isRepair
      ? `Cerere nouă de reparație (${escapeHtml(orderCode)})`
      : `Comandă nouă pe site (${escapeHtml(orderCode)})`;

    try {
      const adminBodyHtml = `
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse: collapse; margin-bottom: 16px;">
          <tr><td style="padding: 9px 0; border-bottom: 1px solid #e2e8f0; width: 150px;"><strong>${isRepair ? 'Reparație / Dispozitiv:' : 'Produs:'}</strong></td><td style="padding: 9px 0; border-bottom: 1px solid #e2e8f0;">${escapeHtml(resolvedTitle)}</td></tr>
          <tr><td style="padding: 9px 0; border-bottom: 1px solid #e2e8f0;"><strong>Preț:</strong></td><td style="padding: 9px 0; border-bottom: 1px solid #e2e8f0;">${escapeHtml(priceLabel)}</td></tr>
          <tr><td style="padding: 9px 0; border-bottom: 1px solid #e2e8f0;"><strong>Predare / Livrare:</strong></td><td style="padding: 9px 0; border-bottom: 1px solid #e2e8f0;">${escapeHtml(deliveryMethod)}</td></tr>
          <tr><td style="padding: 9px 0; border-bottom: 1px solid #e2e8f0;"><strong>Client:</strong></td><td style="padding: 9px 0; border-bottom: 1px solid #e2e8f0;">${escapeHtml(nume)}</td></tr>
          <tr><td style="padding: 9px 0; border-bottom: 1px solid #e2e8f0;"><strong>Telefon:</strong></td><td style="padding: 9px 0; border-bottom: 1px solid #e2e8f0;"><a href="tel:${escapeHtml(telefon)}" style="color: #2563eb; text-decoration: none;">${escapeHtml(telefon)}</a></td></tr>
          <tr><td style="padding: 9px 0; border-bottom: 1px solid #e2e8f0;"><strong>Email:</strong></td><td style="padding: 9px 0; border-bottom: 1px solid #e2e8f0;"><a href="mailto:${escapeHtml(email)}" style="color: #2563eb; text-decoration: none;">${escapeHtml(email)}</a></td></tr>
        </table>
        ${notes ? `<p style="margin: 0 0 6px;"><strong>Detalii / Observații client:</strong></p><div style="white-space: pre-wrap; padding: 12px 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px;">${escapeHtml(notes)}</div>` : ''}
      `;

      const { error } = await resend.emails.send({
        from: RESEND_FROM,
        to: recipients,
        replyTo: email,
        subject: subjectLine,
        html: renderBrandedEmail({
          title: headingLine,
          subtitle: `Trimisă la ${submittedAt}`,
          bodyHtml: adminBodyHtml,
        }),
      });

      if (!error) {
        emailSent = true;
      }

      if (process.env.RESEND_SEND_CLIENT_CONFIRMATION === 'true') {
        const clientBodyHtml = `
          <p style="margin: 0 0 12px;">Salut, <strong>${escapeHtml(nume)}</strong>!</p>
          <p style="margin: 0 0 14px;">Am înregistrat ${isRepair ? 'reparația' : 'comanda'} ta cu numărul <strong>#${escapeHtml(orderCode)}</strong>.</p>
          <div style="padding: 14px 16px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; margin-bottom: 16px;">
            <p style="margin: 0 0 6px;"><strong>${isRepair ? 'Solicitare:' : 'Produs:'}</strong> ${escapeHtml(resolvedTitle)}</p>
            <p style="margin: 0 0 6px;"><strong>Preț:</strong> ${escapeHtml(priceLabel)}</p>
            <p style="margin: 0;"><strong>Metodă aleasă:</strong> ${escapeHtml(deliveryMethod)}</p>
          </div>
          <p style="margin: 0;">Alinutz te va contacta telefonic sau pe WhatsApp în cel mai scurt timp pentru confirmare și detalii.</p>
        `;

        const { error: clientErr } = await resend.emails.send({
          from: RESEND_FROM,
          to: [email],
          subject: `Confirmare ${isRepair ? 'reparație' : 'comandă'} #${orderCode} - Alinutz Service`,
          html: renderBrandedEmail({
            title: `Confirmare #${orderCode}`,
            subtitle: `Trimisă la ${submittedAt}`,
            bodyHtml: clientBodyHtml,
            footerNote: 'Poți răspunde direct la acest email sau pe WhatsApp la 0730 381 465.',
          }),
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
