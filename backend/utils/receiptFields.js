const categories = [
    ['Food', /\b(?:restaurant|cafe|diner|bakery|grocery|groceries|pizza|swiggy|zomato|supermarket)\b/i],
    ['Transport', /\b(?:taxi|uber|ola cab|parking|railway|petrol|diesel|fuel)\b/i],
    ['Healthcare', /\b(?:pharmacy|hospital|clinic|medical|diagnostics)\b/i],
    ['Education', /\b(?:school|college|university|tuition)\b/i],
    ['Entertainment', /\b(?:cinema|theatre|theater|concert|bookmyshow)\b/i],
    ['Bills', /\b(?:electricity|broadband|internet bill|water bill|utility bill)\b/i],
    ['Shopping', /\b(?:apparel|clothing|electronics|amazon|flipkart)\b/i],
];

const totalLabel = /^(?:grand\s+total|(?:total\s+)?(?:amount\s+)?(?:paid|payable)|total\s+(?:amount|paid|due|payable)|net\s+(?:payable|amount|total)|total)(?=\s|[:=₹]|$)\s*[:=]?\s*/i;
const money = /^(?:₹\s*|(?:INR|Rs\.?)\s*)?((?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d{1,2})?)\s*(?:INR|\/-)?$/i;
const datePattern = /\b(?:(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})|(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}))\b/;

function readDate(line) {
    const match = line.match(datePattern);
    if (!match) return null;
    const year = match[1] ?? match[6];
    const month = (match[2] ?? match[5]).padStart(2, '0');
    const day = (match[3] ?? match[4]).padStart(2, '0');
    const iso = `${year}-${month}-${day}`;
    const parsed = new Date(`${iso}T00:00:00.000Z`);
    return Number.isFinite(+parsed) && parsed.toISOString().startsWith(iso + 'T') ? iso : null;
}

function readAmount(lines) {
    const candidates = [];
    lines.forEach((line, index) => {
        const label = line.match(totalLabel)?.[0];
        if (!label) return;
        const value = line.slice(label.length).trim() || lines[index + 1] || '';
        const match = value.match(money);
        if (!match) return;
        const [whole, fraction = ''] = match[1].replaceAll(',', '').split('.');
        const paise = Number(whole + fraction.padEnd(2, '0'));
        if (Number.isSafeInteger(paise) && paise > 0) {
            candidates.push({ paise, explicit: /^\s*(?:grand|net|.*payable|.*paid|.*due)/i.test(label) });
        }
    });
    return candidates.findLast(({ explicit }) => explicit)?.paise ?? candidates.at(-1)?.paise ?? null;
}

export function extractReceiptFields(text) {
    const lines = text.slice(0, 24_000).split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const merchant = lines.slice(0, 8).find((line) => /\p{L}{2}/u.test(line) && !datePattern.test(line) &&
        !/^(?:tax\s+invoice|invoice|receipt|bill\s+of\s+supply|cash\s+memo|original|duplicate|date|gstin|phone|tel\b|www\.|https?:|total|amount|thank you|welcome)\b/i.test(line) &&
        !line.includes('@') && !/\d{6,}/.test(line))?.slice(0, 100) ?? '';
    const dateLines = lines.filter((line) => !/\b(?:due|expiry|expires|valid until|printed)\b/i.test(line));
    const date = dateLines.filter((line) => /\bdate\b/i.test(line)).map(readDate).find(Boolean) ??
        dateLines.map(readDate).find(Boolean) ?? '';
    const category = categories.find(([, pattern]) => pattern.test(lines.slice(0, 12).join(' ')))?.[0] ?? null;
    const foreignCurrency = /[$€£¥]|\b(?:USD|EUR|GBP|AED|CAD|AUD|SGD|CNY|JPY)\b/i.test(text);
    const inrCurrency = /₹|\bINR\b|\bRs\.?\s*\d/i.test(text);
    return { merchant, date, amountPaise: foreignCurrency && !inrCurrency ? null : readAmount(lines), category };
}
