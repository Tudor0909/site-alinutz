function stripHtml(html = '') {
  return String(html)
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<\/(tr|p|div|li|br|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

function inferBrand(text = '') {
  const t = text.toLowerCase();
  if (t.includes('iphone') || t.includes('apple') || t.includes('macbook')) return 'Apple iPhone';
  if (t.includes('samsung') || t.includes('galaxy')) return 'Samsung';
  if (t.includes('xiaomi') || t.includes('redmi') || t.includes('poco')) return 'Xiaomi / Redmi';
  if (t.includes('huawei')) return 'Huawei';
  if (t.includes('motorola') || t.includes('moto ')) return 'Motorola';
  if (t.includes('laptop') || t.includes('lenovo') || t.includes('asus')) return 'Laptop / MacBook';
  if (t.includes('ps5') || t.includes('ps4') || t.includes('xbox')) return 'PC / Consolă';
  return 'Altul';
}

function looksLikeSupplierEmail(from = '', subject = '', text = '') {
  const hay = `${from} ${subject} ${text}`.toLowerCase();
  const keywords = ['gsmnet', 'servicegsm', 'magazin-gsm', 'smartgsm', 'sep-mobile', 'comanda', 'comandă', 'factura', 'factură', 'awb', 'expediere', 'curier', 'display', 'baterie', 'conector', 'mufa'];
  return keywords.some((k) => hay.includes(k));
}

function fallbackExtractItems(text = '') {
  const items = [];
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const qtyRegex = /^(\d+)\s*[x×]\s+(.+?)(?:\s+[-–]\s*|\s+)(\d+(?:[.,]\d{1,2})?)\s*(?:lei|ron)/i;

  for (const line of lines) {
    const m = line.match(qtyRegex);
    if (m) {
      const qty = Math.max(1, parseInt(m[1], 10));
      const name = m[2].trim().slice(0, 120);
      const buyPrice = parseFloat(m[3].replace(',', '.')) || 0;
      items.push({
        name,
        brand: inferBrand(name),
        compatible_model: '',
        qty,
        buy_price_lei: buyPrice,
      });
    }
  }
  return items;
}

async function parseWithGemini(from, subject, plainText) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const prompt = `Analizează acest email primit de un service GSM/IT și extrage dacă este o comandă/factură de piese de la un furnizor.
Răspunde STRICT cu JSON valid fără markdown, în formatul:
{"isSupplierOrder": boolean, "supplier": "nume furnizor", "items": [{"name": "nume piesă", "brand": "Apple iPhone | Samsung | Xiaomi / Redmi | Huawei | Motorola | Laptop / MacBook | PC / Consolă | Altul", "compatible_model": "model telefon/laptop dacă apare", "qty": number, "buy_price_lei": number}]}

Email De la: ${from}
Subiect: ${subject}
Conținut:
${plainText.slice(0, 6000)}`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    }
  );

  if (!res.ok) return null;
  const json = await res.json();
  const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  if (!raw) return null;
  return JSON.parse(raw);
}

async function parseSupplierEmail({ from = '', subject = '', html = '', text = '' }) {
  const plainText = text || stripHtml(html);
  if (!looksLikeSupplierEmail(from, subject, plainText)) {
    return { isSupplierOrder: false, supplier: '', items: [] };
  }

  try {
    const aiResult = await parseWithGemini(from, subject, plainText);
    if (aiResult && aiResult.isSupplierOrder && Array.isArray(aiResult.items) && aiResult.items.length > 0) {
      return {
        isSupplierOrder: true,
        supplier: String(aiResult.supplier || from).slice(0, 120),
        items: aiResult.items.map((it) => ({
          name: String(it.name || 'Piesă').slice(0, 140),
          brand: String(it.brand || inferBrand(it.name)).slice(0, 60),
          compatible_model: String(it.compatible_model || '').slice(0, 100),
          qty: Math.max(1, Math.round(Number(it.qty) || 1)),
          buy_price_lei: Math.max(0, Number(it.buy_price_lei) || 0),
        })),
      };
    }
  } catch {
    // Fallback below if Gemini fails
  }

  const fallbackItems = fallbackExtractItems(plainText);
  if (fallbackItems.length > 0) {
    return {
      isSupplierOrder: true,
      supplier: String(from).slice(0, 120),
      items: fallbackItems,
    };
  }

  return { isSupplierOrder: false, supplier: '', items: [] };
}

module.exports = { parseSupplierEmail };
