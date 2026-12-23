import { createHash, createHmac } from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import Category from '../models/Category.js';
import Transaction from '../models/Transaction.js';
import { recordBudgetAlerts } from '../utils/budgetAlerts.js';
import { recordUnusualSpending } from '../utils/unusualSpending.js';
import { CsvError, csvRow } from '../utils/csv.js';
import { getJwtSecret } from '../utils/session.js';
import {
    exportTransactionRow, readTransactionCsv, reviewTransactionCsv, TRANSACTION_CSV_COLUMNS,
} from '../utils/transactionCsv.js';
import { parseTransactionQuery, visibleCategoryScope } from '../utils/transactionInput.js';
import { lockUserWrites } from '../utils/userAccount.js';

const PREVIEW_AUDIENCE = 'fintrack-transaction-csv-import';
const previewKey = () => createHmac('sha256', getJwtSecret()).update(PREVIEW_AUDIENCE).digest();
const digest = (input) => createHash('sha256').update(input).digest('hex');
const readyDigest = (review) => digest(JSON.stringify(review.ready.map(({ fields, preview }) => [preview.row, fields])));

export function requireCsv(req, res, next) {
    const contentType = req.get('Content-Type')?.split(';')[0].trim().toLowerCase();
    if (contentType !== 'text/csv') return res.status(415).json({ message: 'Upload a CSV file with Content-Type text/csv' });
    next();
}

export async function exportTransactionsCsv(req, res) {
    const { filter, status, message } = parseTransactionQuery(req.query, { paginate: false });
    if (message) return res.status(status).json({ message });

    const userId = req.userId;
    const scope = visibleCategoryScope(userId);
    if (filter.categoryId && !await Category.exists({ _id: filter.categoryId, ...scope })) {
        return res.status(404).json({ message: 'Category not found' });
    }
    const categories = await Category.find(scope).select('name').lean();
    const categoryNames = new Map(categories.map(({ _id, name }) => [String(_id), name]));
    const cursor = Transaction.find({ ...filter, userId }).sort({ date: -1, _id: -1 }).lean().cursor();

    async function* csv() {
        try {
            yield '\uFEFF' + csvRow(TRANSACTION_CSV_COLUMNS);
            for await (const transaction of cursor) {
                yield exportTransactionRow(transaction, categoryNames.get(String(transaction.categoryId)));
            }
        } finally {
            await cursor.close();
        }
    }

    res.attachment('fintrack-transactions.csv').type('text/csv; charset=utf-8').set('Cache-Control', 'no-store');
    await pipeline(Readable.from(csv()), res);
}

function publicPreview(review, req, fileDigest) {
    const { rows, summary, ready } = review;
    const previewToken = ready.length ? jwt.sign({
        fileDigest, readyDigest: readyDigest(review), sessionVersion: req.sessionVersion,
    }, previewKey(), {
        algorithm: 'HS256', subject: req.userId, audience: PREVIEW_AUDIENCE, expiresIn: '15m',
    }) : null;
    return { rows, summary, previewToken };
}

function readConfirmation(req, fileDigest) {
    const token = req.get('X-Import-Preview');
    if (!token) return null;
    try {
        const confirmation = jwt.verify(token, previewKey(), {
            algorithms: ['HS256'], subject: req.userId, audience: PREVIEW_AUDIENCE,
        });
        if (confirmation.fileDigest === fileDigest && confirmation.sessionVersion === req.sessionVersion) return confirmation;
    } catch {
        return null;
    }
    return null;
}

export async function importTransactionsCsv(req, res) {
    res.set('Cache-Control', 'no-store');
    if (req.query.confirm !== undefined && req.query.confirm !== 'true') {
        return res.status(400).json({ message: 'Use confirm=true to save a previewed CSV' });
    }

    let records;
    try {
        records = readTransactionCsv(req.body);
    } catch (error) {
        if (error instanceof CsvError) return res.status(error.status).json({ message: error.message });
        throw error;
    }

    const fileDigest = digest(req.body);
    const userId = req.userId;
    if (req.query.confirm === undefined) {
        const review = await reviewTransactionCsv(records, userId);
        return res.json(publicPreview(review, req, fileDigest));
    }

    const confirmation = readConfirmation(req, fileDigest);
    if (!confirmation) return res.status(400).json({ message: 'Preview this CSV again before importing' });

    const result = await mongoose.connection.transaction(async (session) => {
        if (!await lockUserWrites(userId, req.sessionVersion, session)) return { status: 401 };
        const review = await reviewTransactionCsv(records, userId, session);
        if (!review.ready.length || readyDigest(review) !== confirmation.readyDigest) return { status: 409, review };

        const customCategories = [...new Set(review.ready.filter(({ customCategory }) => customCategory)
            .map(({ fields }) => String(fields.categoryId)))];
        if (customCategories.length) {
            // Match the regular transaction write so custom category changes conflict with this import.
            await Category.updateMany({ userId, _id: { $in: customCategories } }, { $inc: { __v: 1 } }, { session });
        }
        const docs = await Transaction.insertMany(review.ready.map(({ fields }) => ({ ...fields, userId })), { session });
        await recordBudgetAlerts(userId, docs, session);
        await recordUnusualSpending(userId, docs, session);
        return { status: 201, imported: docs.length, skipped: review.rows.length - docs.length };
    });

    if (result.status === 401) return res.status(401).json({ message: 'Authentication required' });
    if (result.status === 409) {
        return res.status(409).json({
            message: 'Transactions or categories changed. Review the updated preview before importing.',
            ...publicPreview(result.review, req, fileDigest),
        });
    }
    res.status(201).json({ imported: result.imported, skipped: result.skipped });
}
