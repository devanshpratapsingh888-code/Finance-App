import sharp from 'sharp';

export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
export const RECEIPT_MIME = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

export class ReceiptError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function signatureFormat(bytes) {
    if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpeg';
    if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png';
    if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp';
    return null;
}

export async function normalizeReceiptImage(bytes, mime) {
    if (!Buffer.isBuffer(bytes) || !bytes.length) throw new ReceiptError(400, 'Choose a receipt image.');
    if (bytes.length > MAX_RECEIPT_BYTES) throw new ReceiptError(413, 'Receipt images must be 5 MB or smaller.');

    try {
        const expected = signatureFormat(bytes);
        if (!expected || RECEIPT_MIME[expected] !== mime) throw new Error('Unsupported image');
        const image = sharp(bytes, { limitInputPixels: 20_000_000, failOn: 'warning' });
        const { format, pages } = await image.metadata();
        if (format !== expected || (pages ?? 1) > 1) {
            throw new Error('Unsupported image');
        }
        const normalized = image.rotate().resize({
            width: 3200, height: 3200, fit: 'inside', withoutEnlargement: true,
        }).flatten({ background: '#ffffff' });
        const jpeg = await normalized.clone().jpeg({ quality: 90 }).toBuffer();
        return jpeg.length <= MAX_RECEIPT_BYTES ? jpeg : await normalized.jpeg({ quality: 72 }).toBuffer();
    } catch {
        throw new ReceiptError(415, 'Choose a valid JPEG, PNG, or WebP image up to 20 megapixels.');
    }
}

export async function readReceiptText(image) {
    const key = process.env.GOOGLE_VISION_API_KEY?.trim();
    if (!key) throw new ReceiptError(503, 'Receipt scanning is not configured.');
    try {
        const response = await fetch('https://vision.googleapis.com/v1/images:annotate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key },
            redirect: 'error',
            signal: AbortSignal.timeout(12_000),
            body: JSON.stringify({ requests: [{
                image: { content: image.toString('base64') },
                features: [{ type: 'DOCUMENT_TEXT_DETECTION' }],
            }] }),
        });
        if (!response.ok) {
            await response.body?.cancel();
            throw new Error('Vision rejected OCR');
        }
        const result = (await response.json()).responses?.[0];
        if (!result || result.error) throw new Error('Vision could not read image');
        return typeof result.fullTextAnnotation?.text === 'string' ? result.fullTextAnnotation.text : '';
    } catch {
        throw new ReceiptError(502, 'Receipt scanning is temporarily unavailable. Try again.');
    }
}
