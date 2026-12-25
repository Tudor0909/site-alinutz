const { Resend } = require('resend');
const { escapeHtml, getRequestBody } = require('./_lib/http');
const { renderBrandedEmail } = require('./_lib/emailTemplate');
const { parseSupplierEmail } = require('./_lib/parseSupplierEmail');
const { getSupabaseAdmin } = require('./_lib/supabase');

const CONTACT_EMAIL_TO = process.env.CONTACT_EMAIL_TO || 'alinutzservice@gmail.com';
const RESEND_FROM = process.env.RESEND_FROM || 'Alinutz Service <contact@alinutzservice.ro>';
const recipients = CONTACT_EMAIL_TO.split(',').map((email) => email.trim()).filter(Boolean);

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  if (!process.env.RESEND_API_KEY) {
    return res.status(500).json({ ok: false, error: 'RESEND_API_KEY is not configured' });
  }

  const event = getRequestBody(req);
  if (!event || event.type !== 'email.received' || !event.data || !event.data.email_id) {
    return res.status(200).json({ ok: true, ignored: true });
  }

  const emailId = String(event.data.email_id);

  try {
    // Fetch verified email content directly from Resend API using the email_id
    const apiRes = await fetch(`https://api.resend.com/emails/receiving/${encodeURIComponent(emailId)}`, {
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      },
    });

    if (!apiRes.ok) {
      const errText = await apiRes.text();
      return res.status(502).json({ ok: false, error: `Resend receiving fetch failed: ${errText}` });
    }

    const received = await apiRes.json();
    const fromAddr = received.from || event.data.from || 'expeditor-necunoscut';
    const toList = Array.isArray(received.to) ? received.to : (event.data.to || []);
    const subject = received.subject || event.data.subject || '(Fără subiect)';

    // Parse supplier order/invoice into Dashboard pending intake (non-blocking)
    let intakeCreated = false;
    try {
      const supabaseAdmin = getSupabaseAdmin();
      if (supabaseAdmin) {
        const parsed = await parseSupplierEmail({
          from: fromAddr,
          subject,
          html: received.html || '',
          text: received.text || '',
        });
        if (parsed.isSupplierOrder && parsed.items.length > 0) {
          const { error: intakeErr } = await supabaseAdmin.from('part_intakes').insert({
            supplier: parsed.supplier,
            email_subject: subject,
            email_from: fromAddr,
            items: parsed.items,
            status: 'pending',
          });
          if (!intakeErr) intakeCreated = true;
        }
      }
    } catch (parseErr) {
      console.error('Supplier email parse warning:', parseErr.message);
    }

    const resend = new Resend(process.env.RESEND_API_KEY);
    const bodyHtml = `
      <div style="padding: 12px 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; margin-bottom: 16px; font-size: 13px;">
        <strong>De la:</strong> ${escapeHtml(fromAddr)}<br>
        <strong>Către:</strong> ${escapeHtml(toList.join(', '))}<br>
        <strong>Subiect:</strong> ${escapeHtml(subject)}
      </div>
      <div>${received.html || `<pre style="white-space: pre-wrap; font-family: inherit;">${escapeHtml(received.text || '')}</pre>`}</div>
    `;

    const { error } = await resend.emails.send({
      from: RESEND_FROM,
      to: recipients,
      replyTo: fromAddr,
      subject: `[Inbox ${toList.join(', ') || 'alinutzservice.ro'}] ${subject}`,
      html: renderBrandedEmail({
        title: 'Email primit pe domeniul alinutzservice.ro',
        bodyHtml,
      }),
    });

    if (error) {
      return res.status(500).json({ ok: false, error: error.message });
    }

    return res.status(200).json({ ok: true, forwarded: true, intakeCreated });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
};
