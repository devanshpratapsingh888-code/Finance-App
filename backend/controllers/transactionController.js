import mongoose from 'mongoose';
import Category from '../models/Category.js';
import Receipt from '../models/Receipt.js';
import Transaction from '../models/Transaction.js';
import { parseTransactionBody, parseTransactionQuery, visibleCategoryScope } from '../utils/transactionInput.js';
import { recordBudgetAlerts } from '../utils/budgetAlerts.js';
import { recordUnusualSpending } from '../utils/unusualSpending.js';
import { lockUserWrites } from '../utils/userAccount.js';
import { scheduleReceiptCleanup } from '../services/receiptStorage.js';

const NOT_FOUND = { status: 404, message: 'Transaction not found' };
const CATEGORY_NOT_FOUND = { status: 404, message: 'Category not found' };
const NOT_AUTHENTICATED = { status: 401, message: 'Authentication required' };

function visibleCategory(categoryId, userId) {
    return { _id: categoryId, ...visibleCategoryScope(userId) };
}

export function transactionResponse(transaction) {
    const { _id, userId, categoryId, title, amount, type, date, description, paymentMethod, createdAt, updatedAt } = transaction;
    return { id: _id.toString(), userId, categoryId, title, amount, type, date, description, paymentMethod, createdAt, updatedAt,
        receiptId: transaction.receiptId ?? null, unusualSpending: transaction.unusualSpending ?? null };
}

function sendError(res, { status, message }) {
    return res.status(status).json({ message });
}

async function checkCategory(categoryId, userId, type, session) {
    const category = await Category.findOne(visibleCategory(categoryId, userId)).session(session);
    if (!category) return CATEGORY_NOT_FOUND;
    if (category.type !== type) return { status: 400, message: 'Category must match the transaction type' };

    if (!category.isDefault) {
        // Write to the category in the same session so deletion and type changes conflict with this write.
        await Category.updateOne({ _id: category._id, userId }, { $inc: { __v: 1 } }, { session });
    }
}

export async function listTransactions(req, res) {
    const query = parseTransactionQuery(req.query);
    if (query.message) return sendError(res, query);
    const { filter, skip, limit } = query;
    if (filter.categoryId && !await Category.exists(visibleCategory(filter.categoryId, req.userId))) {
        return sendError(res, CATEGORY_NOT_FOUND);
    }

    filter.userId = req.userId;
    const [items, total] = await Promise.all([
        Transaction.find(filter).sort({ date: -1, _id: -1 }).skip(skip).limit(limit),
        Transaction.countDocuments(filter),
    ]);
    res.json({ items: items.map(transactionResponse), total });
}

export async function getTransaction(req, res) {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return sendError(res, NOT_FOUND);
    const transaction = await Transaction.findOne({ _id: req.params.id, userId: req.userId });
    if (!transaction) return sendError(res, NOT_FOUND);
    res.json({ transaction: transactionResponse(transaction) });
}

export async function saveNewTransaction(userId, fields, session, receiptId) {
    const error = await checkCategory(fields.categoryId, userId, fields.type, session);
    if (error) return error;

    const [transaction] = await Transaction.create([{ ...fields, userId, receiptId }], { session });
    await recordBudgetAlerts(userId, [transaction], session);
    await recordUnusualSpending(userId, [transaction], session);
    return { transaction };
}

export async function createTransaction(req, res) {
    const input = parseTransactionBody(req.body, true);
    if (input.message) return sendError(res, input);

    const { userId } = req;
    const result = await mongoose.connection.transaction(async (session) => {
        if (!await lockUserWrites(userId, req.sessionVersion, session)) return NOT_AUTHENTICATED;
        return saveNewTransaction(userId, input.fields, session);
    });
    if (result.message) return sendError(res, result);
    res.status(201).json({ transaction: transactionResponse(result.transaction) });
}

export async function updateTransaction(req, res) {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return sendError(res, NOT_FOUND);
    const owned = { _id: req.params.id, userId: req.userId };
    const input = parseTransactionBody(req.body);
    const result = await mongoose.connection.transaction(async (session) => {
        const current = await Transaction.findOne(owned).session(session);
        if (!current) return NOT_FOUND;
        if (input.message) return input;

        const categoryId = input.fields.categoryId ?? current.categoryId;
        const type = input.fields.type ?? current.type;
        if (!await lockUserWrites(owned.userId, req.sessionVersion, session)) {
            return NOT_AUTHENTICATED;
        }
        const error = await checkCategory(categoryId, owned.userId, type, session);
        if (error) return error;

        const transaction = await Transaction.findOneAndUpdate(owned, { $set: input.fields }, {
            session, runValidators: true, returnDocument: 'after',
        });
        await recordBudgetAlerts(owned.userId, [current, transaction], session);
        if (current.amount !== transaction.amount || current.type !== transaction.type ||
            !current.categoryId.equals(transaction.categoryId) || +current.date !== +transaction.date) {
            await recordUnusualSpending(owned.userId, [transaction], session);
        }
        return { transaction };
    });
    if (result.message) return sendError(res, result);
    res.json({ transaction: transactionResponse(result.transaction) });
}

export async function reviewUnusualSpending(req, res) {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return sendError(res, NOT_FOUND);
    const { action } = req.body ?? {};
    if (Object.keys(req.body ?? {}).length !== 1 || !['dismiss', 'useful', 'not_useful'].includes(action)) {
        return sendError(res, { status: 400, message: 'Choose dismiss, useful, or not_useful' });
    }
    const changes = action === 'dismiss'
        ? { 'unusualSpending.dismissedAt': new Date() }
        : { 'unusualSpending.feedback': action };
    const transaction = await Transaction.findOneAndUpdate({
        _id: req.params.id, userId: req.userId, 'unusualSpending.active': true,
    }, { $set: changes }, { returnDocument: 'after', runValidators: true, timestamps: false });
    if (!transaction) return sendError(res, { status: 404, message: 'Unusual spending flag not found' });
    res.json({ transaction: transactionResponse(transaction) });
}

export async function deleteTransaction(req, res) {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return sendError(res, NOT_FOUND);
    const { userId } = req;
    const deleted = await mongoose.connection.transaction(async (session) => {
        const transaction = await Transaction.findOneAndDelete({ _id: req.params.id, userId }, { session }).select('receiptId');
        if (!transaction) return false;
        if (transaction.receiptId) {
            await Receipt.deleteOne({ _id: transaction.receiptId, userId, transactionId: transaction._id }, { session });
            await scheduleReceiptCleanup([transaction.receiptId], new Date(), session);
        }
        return true;
    });
    if (!deleted) return sendError(res, NOT_FOUND);
    res.sendStatus(204);
}
