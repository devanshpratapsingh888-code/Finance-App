import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import ReceiptCleanup from '../models/ReceiptCleanup.js';
import { ReceiptError } from './receiptVision.js';

const receiptKey = (receiptId) => `receipts/${receiptId}`;
const LINK_SECONDS = 60;
let client;

function r2Bucket() {
    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
    const bucket = process.env.R2_RECEIPTS_BUCKET?.trim();
    const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
    if (!/^[a-f\d]{32}$/i.test(accountId ?? '') || !bucket || !accessKeyId || !secretAccessKey) {
        throw new ReceiptError(503, 'Receipt storage is not configured.');
    }
    client ??= new S3Client({
        endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
        region: 'auto', forcePathStyle: true, maxAttempts: 1,
        credentials: { accessKeyId, secretAccessKey }, requestChecksumCalculation: 'WHEN_REQUIRED',
    });
    return { client, bucket };
}

export const receiptStorage = {
    ready() {
        r2Bucket();
    },
    async put(receiptId, image) {
        const { client: storage, bucket } = r2Bucket();
        try {
            await storage.send(new PutObjectCommand({
                Bucket: bucket, Key: receiptKey(receiptId), Body: image, ContentType: 'image/jpeg',
                CacheControl: 'private, no-store', ContentDisposition: 'attachment; filename="receipt.jpg"',
            }), { abortSignal: AbortSignal.timeout(10_000) });
        } catch {
            throw new ReceiptError(502, 'Could not store your receipt. Try again.');
        }
    },
    async link(receiptId) {
        const { client: storage, bucket } = r2Bucket();
        const url = await getSignedUrl(storage, new GetObjectCommand({
            Bucket: bucket, Key: receiptKey(receiptId),
        }), { expiresIn: LINK_SECONDS });
        return { url, expiresIn: LINK_SECONDS };
    },
    async remove(key) {
        const { client: storage, bucket } = r2Bucket();
        await storage.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }), {
            abortSignal: AbortSignal.timeout(10_000),
        });
    },
};

export async function scheduleReceiptCleanup(ids, deleteAfter, session) {
    if (!ids.length) return;
    await ReceiptCleanup.bulkWrite(ids.map((id) => ({
        updateOne: {
            filter: { _id: receiptKey(id) }, update: { $min: { deleteAfter } }, upsert: true,
        },
    })), { session });
}

export function cancelReceiptCleanup(receiptId, session) {
    return ReceiptCleanup.deleteOne({ _id: receiptKey(receiptId) }, { session });
}

export async function runReceiptCleanup() {
    if (!process.env.R2_RECEIPTS_BUCKET) return;
    const jobs = await ReceiptCleanup.find({ deleteAfter: { $lte: new Date() } }).sort({ deleteAfter: 1 }).limit(20).lean();
    for (const { _id, deleteAfter } of jobs) {
        try {
            await receiptStorage.remove(_id);
            await ReceiptCleanup.deleteOne({ _id, deleteAfter });
        } catch {
            await ReceiptCleanup.updateOne({ _id, deleteAfter }, { $set: { deleteAfter: new Date(Date.now() + 120_000) } });
            console.warn('Receipt storage cleanup will retry.');
        }
    }
}

export function startReceiptCleanup() {
    let busy = false;
    setInterval(async () => {
        if (busy) return;
        busy = true;
        try {
            await runReceiptCleanup();
        } catch {
            console.warn('Could not process receipt cleanup.');
        } finally {
            busy = false;
        }
    }, 30_000).unref();
}
