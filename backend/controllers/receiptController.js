import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { saveNewTransaction, transactionResponse } from './transactionController.js';
import Category from '../models/Category.js';
import Receipt from '../models/Receipt.js';
import Transaction from '../models/Transaction.js';
import { cancelReceiptCleanup, receiptStorage, scheduleReceiptCleanup } from '../services/receiptStorage.js';
import { normalizeReceiptImage, readReceiptText, ReceiptError } from '../services/receiptVision.js';
import { extractReceiptFields } from '../utils/receiptFields.js';
import { parseTransactionBody, visibleCategoryScope } from '../utils/transactionInput.js';
import { lockUserWrites } from '../utils/userAccount.js';

const DRAFT_MS = 20 * 60_000;
const CLEANUP_GRACE_MS = 5 * 60_000;
const NOT_FOUND = { status: 404, message: 'Receipt not found or preview expired.' };
const AUTH_REQUIRED = { status: 401, message: 'Authentication required' };
const DUPLICATE = { status: 409, message: 'This exact receipt image is already attached to an expense.', duplicate: true };

function savedReceipt(userId, fileHash) {
    return { userId, fileHash, transactionId: { $ne: null } };
}

export async function previewReceipt(req, res) {
    const userId = req.userId;
    const mime = req.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase();
    const image = await normalizeReceiptImage(req.body, mime);
    receiptStorage.ready();
    const fileHash = createHash('sha256').update(req.body).digest('hex');
    const fields = extractReceiptFields(await readReceiptText(image));
    const expiresAt = new Date(Date.now() + DRAFT_MS);
    const result = await mongoose.connection.transaction(async (session) => {
        if (!await lockUserWrites(userId, req.sessionVersion, session)) return null;
        const category = fields.category ? await Category.findOne({
            ...visibleCategoryScope(userId), type: 'expense', name: fields.category,
        }).sort({ isDefault: 1 }).select('_id').session(session).lean() : null;
        const duplicate = Boolean(await Receipt.exists(savedReceipt(userId, fileHash)).session(session));
        const [draft] = await Receipt.create([{ userId, fileHash, draftImage: image, expiresAt }], { session });
        // The queue survives an interrupted R2 upload or database rollback during confirmation.
        await scheduleReceiptCleanup([draft._id], new Date(+expiresAt + CLEANUP_GRACE_MS), session);
        return {
            receiptId: draft.id, expiresAt, duplicate,
            fields: { merchant: fields.merchant, date: fields.date, amountPaise: fields.amountPaise, categoryId: category?._id ?? null },
        };
    });
    if (!result) return res.status(AUTH_REQUIRED.status).json({ message: AUTH_REQUIRED.message });
    res.json(result);
}

export async function confirmReceipt(req, res) {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) throw new ReceiptError(NOT_FOUND.status, NOT_FOUND.message);
    const { allowDuplicate = false, expense } = req.body ?? {};
    if (typeof allowDuplicate !== 'boolean' || Object.keys(req.body ?? {}).some((key) => !['allowDuplicate', 'expense'].includes(key))) {
        throw new ReceiptError(400, 'Provide the reviewed expense and a duplicate confirmation if needed.');
    }
    const input = parseTransactionBody(expense, true);
    if (input.message) throw new ReceiptError(input.status, input.message);
    if (input.fields.type !== 'expense') throw new ReceiptError(400, 'Receipts can only be attached to expenses.');

    const { userId } = req;
    const owned = { userId, _id: req.params.id };
    const result = await mongoose.connection.transaction(async (session) => {
        if (!await lockUserWrites(userId, req.sessionVersion, session)) return AUTH_REQUIRED;
        const receipt = await Receipt.findOne(owned).select('+draftImage').session(session);
        if (!receipt) return NOT_FOUND;
        if (receipt.transactionId) {
            const transaction = await Transaction.findOne({ userId, _id: receipt.transactionId }).session(session);
            return transaction ? { transaction, status: 200 } : NOT_FOUND;
        }
        if (!receipt.draftImage || +receipt.expiresAt <= Date.now()) return NOT_FOUND;
        if (!allowDuplicate && await Receipt.exists(savedReceipt(userId, receipt.fileHash)).session(session)) return DUPLICATE;

        const saved = await saveNewTransaction(userId, input.fields, session, receipt._id);
        if (saved.message) return saved;
        await Receipt.updateOne(owned, {
            $set: { transactionId: saved.transaction._id },
            $unset: { draftImage: '', expiresAt: '' },
        }, { session });
        await receiptStorage.put(receipt.id, Buffer.from(receipt.draftImage));
        await cancelReceiptCleanup(receipt.id, session);
        return { transaction: saved.transaction, status: 201 };
    });
    if (result.message) return res.status(result.status).json({ message: result.message, ...(result.duplicate ? { duplicate: true } : {}) });
    res.status(result.status).json({ transaction: transactionResponse(result.transaction) });
}

export async function receiptLink(req, res) {
    if (!mongoose.isObjectIdOrHexString(req.params.id) ||
        !await Receipt.exists({ _id: req.params.id, userId: req.userId, transactionId: { $ne: null } })) {
        throw new ReceiptError(NOT_FOUND.status, NOT_FOUND.message);
    }
    res.json(await receiptStorage.link(req.params.id));
}
