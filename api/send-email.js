const { Resend } = require('resend');
const { escapeHtml, normalizeText, isValidEmail, getRequestBody } = require('./_lib/http');
const { renderBrandedEmail } = require('./_lib/emailTemplate');

const CONTACT_EMAIL_TO = process.env.CONTACT_EMAIL_TO || 'alinutzservice@gmail.com';
const RESEND_FROM = process.env.RESEND_FROM || 'Alinutz Service <contact@alinutzservice.ro>';
const recipients = CONTACT_EMAIL_TO.split(',').map((email) => email.trim()).filter(Boolean);

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const body = getRequestBody(req);
  if (!body) {
    return res.status(400).json({
      success: false,
      error: 'Cererea trimisa nu este valida.',
    });
  }

  if (!process.env.RESEND_API_KEY) {
    return res.status(500).json({
      success: false,
      error: 'RESEND_API_KEY is not configured',
    });
  }

  const nume = normalizeText(body.nume);
  const telefon = normalizeText(body.telefon);
  const email = normalizeText(body.email).toLowerCase();
  const dispozitiv = normalizeText(body.dispozitiv) || 'Întrebare generală';
  const mesaj = normalizeText(body.mesaj);

  if (!nume || !telefon || !email || !mesaj) {
    return res.status(400).json({
      success: false,
      error: 'Toate campurile sunt obligatorii.',
    });
  }

  if (!isValidEmail(email)) {
    return res.status(400).json({
      success: false,
      error: 'Adresa de email nu este valida.',
    });
  }

  const resend = new Resend(process.env.RESEND_API_KEY);
  const submittedAt = new Intl.DateTimeFormat('ro-RO', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/Bucharest',
  }).format(new Date());

  try {
    const bodyHtml = `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse: collapse; margin-bottom: 16px;">
        <tr><td style="padding: 9px 0; border-bottom: 1px solid #e2e8f0; width: 140px;"><strong>Nume:</strong></td><td style="padding: 9px 0; border-bottom: 1px solid #e2e8f0;">${escapeHtml(nume)}</td></tr>
        <tr><td style="padding: 9px 0; border-bottom: 1px solid #e2e8f0;"><strong>Telefon:</strong></td><td style="padding: 9px 0; border-bottom: 1px solid #e2e8f0;"><a href="tel:${escapeHtml(telefon)}" style="color: #2563eb; text-decoration: none;">${escapeHtml(telefon)}</a></td></tr>
        <tr><td style="padding: 9px 0; border-bottom: 1px solid #e2e8f0;"><strong>Email:</strong></td><td style="padding: 9px 0; border-bottom: 1px solid #e2e8f0;"><a href="mailto:${escapeHtml(email)}" style="color: #2563eb; text-decoration: none;">${escapeHtml(email)}</a></td></tr>
        <tr><td style="padding: 9px 0; border-bottom: 1px solid #e2e8f0;"><strong>Subiect / Tip:</strong></td><td style="padding: 9px 0; border-bottom: 1px solid #e2e8f0;">${escapeHtml(dispozitiv)}</td></tr>
      </table>
      <p style="margin: 0 0 6px;"><strong>Mesaj:</strong></p>
      <div style="white-space: pre-wrap; padding: 12px 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px;">${escapeHtml(mesaj)}</div>
    `;

    const { data, error } = await resend.emails.send({
      from: RESEND_FROM,
      to: recipients,
      replyTo: email,
      subject: `Întrebare nouă de la ${nume} (${telefon}) - Alinutz Service`,
      html: renderBrandedEmail({
        title: 'Întrebare nouă de pe site',
        subtitle: `Trimisă la ${submittedAt}`,
        bodyHtml,
      }),
    });

    if (error) {
      return res.status(400).json({ success: false, error: error.message });
    }

    return res.status(200).json({ success: true, data });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
};
