import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Receipt from '../models/Receipt.js';
import ReceiptCleanup from '../models/ReceiptCleanup.js';
import { runReceiptCleanup } from '../services/receiptStorage.js';
import { MAX_RECEIPT_BYTES } from '../services/receiptVision.js';
import { extractReceiptFields } from '../utils/receiptFields.js';
import { client, password, registerAgent, useTestDatabase } from './fixtures.js';

describe('receipt extraction', () => {
    it('reads an INR total in paise and prefers receipt date and grand total', () => {
        expect(extractReceiptFields('Corner Cafe\nTax invoice\nDate: 04/02/2026\nDue date: 25/02/2026\nSubtotal 1,000.00\nGrand Total\n₹1,234.05'))
            .toEqual({ merchant: 'Corner Cafe', date: '2026-02-04', amountPaise: 123405, category: 'Food' });
    });

    it('leaves ambiguous, invalid and non-INR values for review', () => {
        expect(extractReceiptFields('Invoice\nDate 30/02/2026\nSubtotal ₹1000\nTax ₹20')).toMatchObject({ date: '', amountPaise: null });
        expect(extractReceiptFields('Shop\nTotal USD 50')).toMatchObject({ amountPaise: null });
        expect(extractReceiptFields('')).toEqual({ merchant: '', date: '', amountPaise: null, category: null });
    });
});

describe('receipt upload and confirmation', () => {
    const db = useTestDatabase();
    const endpoint = '/api/receipts';
    const receiptText = 'Corner Cafe\nTax invoice\nDate 04/02/2026\nGrand Total INR 345.60';
    const jpg = () => fixture('jpeg');
    const fixture = (format) => sharp({
        create: { width: 100, height: 100, channels: 3, background: '#fff' },
    }).toFormat(format).toBuffer();
    const preview = (agent, image, mime = 'image/jpeg') =>
        agent.post(endpoint + '/preview').set('Content-Type', mime).send(image);
    const confirm = (agent, id, fields = {}, extra = {}) =>
        agent.post(`${endpoint}/${id}/confirm`).send({
            expense: { title: 'Edited merchant', date: '2026-02-05', type: 'expense', categoryId: db.categories.food, amount: 33001, ...fields },
            ...extra,
        });

    let fetchSpy;
    let storageSpy;
    const objects = new Map();

    beforeEach(() => {
        objects.clear();
        vi.stubEnv('GOOGLE_VISION_API_KEY', 'ocr-test-key');
        vi.stubEnv('CLOUDFLARE_ACCOUNT_ID', 'a'.repeat(32));
        vi.stubEnv('R2_RECEIPTS_BUCKET', 'test-receipts');
        vi.stubEnv('R2_ACCESS_KEY_ID', 'test-access-key');
        vi.stubEnv('R2_SECRET_ACCESS_KEY', 'test-secret-key');
        const existingFetch = globalThis.fetch;
        fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options) => {
            if (url !== 'https://vision.googleapis.com/v1/images:annotate') return existingFetch(url, options);
            const [item] = JSON.parse(options.body).requests;
            expect(item.features).toEqual([{ type: 'DOCUMENT_TEXT_DETECTION' }]);
            expect(options.headers['X-Goog-Api-Key']).toBe('ocr-test-key');
            expect((await sharp(Buffer.from(item.image.content, 'base64')).metadata()).format).toBe('jpeg');
            return Response.json({ responses: [{ fullTextAnnotation: { text: receiptText } }] });
        });
        storageSpy = vi.spyOn(S3Client.prototype, 'send').mockImplementation(async (command) => {
            const { Key, Body } = command.input;
            if (command instanceof PutObjectCommand) {
                expect(command.input).toMatchObject({ Bucket: 'test-receipts', CacheControl: 'private, no-store', ContentType: 'image/jpeg' });
                objects.set(Key, Body);
            } else if (command instanceof DeleteObjectCommand) {
                objects.delete(Key);
            } else {
                throw Error('Unexpected R2 call');
            }
            return {};
        });
    });

    afterEach(() => {
        fetchSpy.mockRestore();
        storageSpy.mockRestore();
    });

    it('scans three real image formats, rejects mismatches and oversized files, and does not save on preview', async () => {
        const { agent } = await registerAgent(db.app, 'ReceiptScan');
        await preview(client(db.app), await jpg()).expect(401);
        for (const format of ['jpeg', 'png', 'webp']) {
            const { body } = await preview(agent, await fixture(format), 'image/' + format).expect(200);
            expect(body.fields).toEqual({ merchant: 'Corner Cafe', date: '2026-02-04', amountPaise: 34560, categoryId: db.categories.food });
            await agent.get(`${endpoint}/${body.receiptId}/link`).expect(404);
        }
        await preview(agent, await fixture('png')).expect(415);
        await preview(agent, Buffer.from('<svg />')).expect(415);
        await preview(agent, (await jpg()).subarray(0, 24)).expect(415);
        await preview(agent, Buffer.alloc(MAX_RECEIPT_BYTES + 1)).expect(413);
        expect((await agent.get('/api/transactions').expect(200)).body.total).toBe(0);
        expect(objects.size).toBe(0);
    });

    it('confirms editable fields once, scopes links and duplicate checks, and cleans up deleted images', async () => {
        const { agent, user } = await registerAgent(db.app, 'ReceiptOwner');
        const { agent: other } = await registerAgent(db.app, 'ReceiptVisitor');
        const image = await jpg();
        const { body: draft } = await preview(agent, image).expect(200);
        expect(draft.duplicate).toBe(false);
        await confirm(other, draft.receiptId).expect(404);
        await confirm(agent, draft.receiptId, { amount: 0 }).expect(400);
        await confirm(agent, draft.receiptId, { categoryId: db.categories.salary }).expect(400);
        await confirm(agent, draft.receiptId, { userId: user.id }).expect(400);
        expect(objects.size).toBe(0);

        const responses = await Promise.all([confirm(agent, draft.receiptId), confirm(agent, draft.receiptId)]);
        expect(responses.map(({ status }) => status).sort()).toEqual([200, 201]);
        const { transaction } = responses[0].body;
        expect(responses[1].body.transaction.id).toBe(transaction.id);
        expect(transaction).toMatchObject({ title: 'Edited merchant', amount: 33001, receiptId: draft.receiptId });
        expect(objects.size).toBe(1);
        const saved = await Receipt.findOne({ _id: draft.receiptId, userId: user.id }).select('+draftImage').lean();
        expect(saved.draftImage).toBeUndefined();
        expect(saved.expiresAt).toBeUndefined();
        await agent.get('/api/transactions/' + transaction.id).expect(200);
        await other.get(`${endpoint}/${draft.receiptId}/link`).expect(404);
        const { body: link } = await agent.get(`${endpoint}/${draft.receiptId}/link`).expect(200);
        const signed = new URL(link.url);
        expect(link.expiresIn).toBe(60);
        expect(signed.hostname).toBe(`${'a'.repeat(32)}.r2.cloudflarestorage.com`);
        expect(signed.searchParams.get('X-Amz-Expires')).toBe('60');
        expect(signed.searchParams.get('X-Amz-Signature')).toBeTruthy();

        const { body: retry } = await preview(agent, image).expect(200);
        expect(retry.duplicate).toBe(true);
        await confirm(agent, retry.receiptId).expect(409);
        expect((await agent.get('/api/transactions').expect(200)).body.total).toBe(1);
        await confirm(agent, retry.receiptId, {}, { allowDuplicate: true }).expect(201);
        expect((await preview(other, image).expect(200)).body.duplicate).toBe(false);
        const { body: archive } = await agent.get('/api/users/me/export').expect(200);
        expect(archive.receipts).toHaveLength(2);
        expect(archive.receipts[0]).not.toHaveProperty('fileHash');
        await agent.delete('/api/transactions/' + transaction.id).expect(204);
        await agent.get(`${endpoint}/${draft.receiptId}/link`).expect(404);
        await agent.delete('/api/users/me').send({ currentPassword: password }).expect(204);
        await runReceiptCleanup();
        expect(objects.size).toBe(0);
        expect(await Receipt.find({ userId: user.id })).toHaveLength(0);
    });

    it('leaves no expense after storage failure and can retry the same preview', async () => {
        const { agent, user } = await registerAgent(db.app, 'ReceiptRetry');
        const { body: draft } = await preview(agent, await jpg()).expect(200);
        storageSpy.mockRejectedValueOnce(Error('provider unavailable'));
        await confirm(agent, draft.receiptId).expect(502);
        expect((await agent.get('/api/transactions').expect(200)).body.total).toBe(0);
        expect(await ReceiptCleanup.exists({ _id: 'receipts/' + draft.receiptId })).toBeTruthy();
        await confirm(agent, draft.receiptId).expect(201);
        expect(await ReceiptCleanup.exists({ _id: 'receipts/' + draft.receiptId })).toBeNull();

        const { body: expired } = await preview(agent, await jpg()).expect(200);
        await Receipt.updateOne({ _id: expired.receiptId, userId: user.id }, { expiresAt: new Date(0) });
        await confirm(agent, expired.receiptId).expect(404);
    });
});
