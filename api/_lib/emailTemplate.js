const { escapeHtml } = require('./http');

function renderBrandedEmail({ title, subtitle = '', bodyHtml, footerNote = '' }) {
  return `
<!DOCTYPE html>
<html lang="ro">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: Arial, Helvetica, sans-serif; color: #0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f1f5f9; padding: 24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 600px; background-color: #ffffff; border-radius: 14px; overflow: hidden; border: 1px solid #e2e8f0;">
          <!-- Header with Logo -->
          <tr>
            <td style="background: linear-gradient(135deg, #050b14 0%, #0f172a 100%); padding: 18px 28px; border-bottom: 2px solid #00f0ff;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="vertical-align: middle;">
                    <img src="https://www.alinutzservice.ro/imagine/logo-alinutz.jpg" alt="Alinutz Service" width="54" height="54" style="display: inline-block; vertical-align: middle; border-radius: 10px; background: #ffffff; padding: 3px; margin-right: 12px;">
                    <span style="display: inline-block; vertical-align: middle; font-size: 20px; font-weight: 800; color: #ffffff; letter-spacing: -0.02em;">Alinutz<span style="color: #00f0ff;">Service</span></span>
                  </td>
                  <td align="right" style="vertical-align: middle; font-size: 12px; color: #94a3b8;">
                    GSM &amp; IT Service
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Title -->
          <tr>
            <td style="padding: 26px 28px 8px;">
              <h1 style="margin: 0; font-size: 20px; line-height: 1.3; color: #0f172a;">${escapeHtml(title)}</h1>
              ${subtitle ? `<p style="margin: 6px 0 0; font-size: 13px; color: #64748b;">${escapeHtml(subtitle)}</p>` : ''}
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding: 16px 28px 26px; font-size: 15px; line-height: 1.6; color: #1e293b;">
              ${bodyHtml}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color: #f8fafc; padding: 18px 28px; border-top: 1px solid #e2e8f0; font-size: 12px; color: #64748b; line-height: 1.6;">
              ${footerNote ? `<p style="margin: 0 0 8px;">${escapeHtml(footerNote)}</p>` : ''}
              <strong>Alinutz Service</strong> · Fântânele, Iași · Tel: <a href="tel:+40730381465" style="color: #2563eb; text-decoration: none;">0730 381 465</a> · <a href="https://www.alinutzservice.ro" style="color: #2563eb; text-decoration: none;">www.alinutzservice.ro</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

module.exports = { renderBrandedEmail };
