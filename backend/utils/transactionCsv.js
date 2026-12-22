import mongoose from 'mongoose';
import Category from '../models/Category.js';
import Transaction from '../models/Transaction.js';
import { CsvError, csvRow, parseCsv } from './csv.js';
import { parseTransactionBody, visibleCategoryScope } from './transactionInput.js';

export const TRANSACTION_CSV_COLUMNS = [
    'date', 'type', 'category', 'title', 'amount_inr', 'description', 'payment_method', 'category_id',
];
const REQUIRED_COLUMNS = ['date', 'type', 'title', 'amount_inr'];
const UTC_DAY_MS = 24 * 60 * 60 * 1000;

export function exportTransactionRow(transaction, categoryName) {
    const whole = Math.trunc(transaction.amount / 100);
    const fraction = String(transaction.amount % 100).padStart(2, '0');
    return csvRow([
        transaction.date.toISOString(), transaction.type, categoryName, transaction.title, `${whole}.${fraction}`,
        transaction.description, transaction.paymentMethod, transaction.categoryId,
    ]);
}

export function readTransactionCsv(buffer) {
    const [header, ...records] = parseCsv(buffer);
    if (!header) throw new CsvError('The CSV needs a header row');
    const columns = header.cells.map((name) => name.trim().toLowerCase());
    if (new Set(columns).size !== columns.length || columns.some((name) => !TRANSACTION_CSV_COLUMNS.includes(name))) {
        throw new CsvError('The CSV has unknown or repeated columns. Use the sample file headers.');
    }
    if (REQUIRED_COLUMNS.some((name) => !columns.includes(name)) ||
        (!columns.includes('category') && !columns.includes('category_id'))) {
        throw new CsvError('The CSV needs date, type, title, amount_inr, and category or category_id columns');
    }
    if (!records.length) throw new CsvError('The CSV needs at least one data row');

    return records.map(({ row, cells }) => ({
        row,
        values: cells.length === columns.length
            ? Object.fromEntries(columns.map((name, index) => [name, cells[index].trim()]))
            : null,
    }));
}

function toPaise(rupees) {
    const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(rupees);
    if (!match) return null;
    const value = Number(match[1] + (match[2] ?? '').padEnd(2, '0'));
    return Number.isSafeInteger(value) && value > 0 ? value : null;
}

const categoryKey = (type, name) => JSON.stringify([type, name.toLowerCase()]);

async function findCategories(userId, session) {
    const categories = await Category.find(visibleCategoryScope(userId)).select('name type userId').session(session).lean();
    const byId = new Map();
    const byName = new Map();
    for (const category of categories) {
        byId.set(category._id.toString(), category);
        const key = categoryKey(category.type, category.name);
        const matches = byName.get(key) ?? [];
        matches.push(category);
        byName.set(key, matches);
    }
    return { byId, byName };
}

function reviewRow({ row, values }, categories) {
    const preview = { row, status: 'invalid' };
    if (!values) return { preview: { ...preview, message: 'The number of cells does not match the headers.' } };
    Object.assign(preview, {
        title: values.title.slice(0, 100), category: values.category?.slice(0, 100),
        type: values.type.slice(0, 16), date: values.date.slice(0, 40), amountText: values.amount_inr.slice(0, 32),
    });

    function invalid(message) {
        return { preview: { ...preview, message } };
    }

    const type = values.type.toLowerCase();
    if (type !== 'income' && type !== 'expense') return invalid('Type must be income or expense.');
    const amount = toPaise(values.amount_inr);
    if (amount === null) return invalid('Amount must be positive rupees with up to two decimal places.');

    let category;
    if (values.category_id) {
        if (!mongoose.isObjectIdOrHexString(values.category_id)) return invalid('Category ID is invalid.');
        category = categories.byId.get(values.category_id.toLowerCase());
    } else if (values.category) {
        const matches = categories.byName.get(categoryKey(type, values.category)) ?? [];
        if (matches.length > 1) return invalid('More than one category matches. Use category_id to choose one.');
        [category] = matches;
    }
    if (!category || category.type !== type) return invalid('Choose an available category that matches the transaction type.');

    const { fields, message } = parseTransactionBody({
        categoryId: category._id, title: values.title, amount, type, date: values.date,
        description: values.description ?? '', paymentMethod: values.payment_method ?? '',
    }, true);
    if (message) return invalid(message);

    return {
        fields,
        customCategory: category.userId != null,
        preview: { ...preview, category: category.name.slice(0, 100), type, amountPaise: amount, status: 'ready' },
    };
}

function dayStart(date) {
    const day = new Date(date);
    day.setUTCHours(0, 0, 0, 0);
    return day.getTime();
}

function duplicateKey({ title, date, type, categoryId, amount }) {
    const name = title.trim().normalize('NFKC').toLowerCase().replace(/^'(?=\s*[=+\-@])/u, '');
    return JSON.stringify([dayStart(date), type, String(categoryId), amount, name]);
}

async function findExistingKeys(userId, candidates, session) {
    const matches = new Set();
    if (!candidates.length) return matches;

    const days = new Set(candidates.map(({ fields }) => dayStart(fields.date)));
    const wanted = new Set(candidates.map(({ fields }) => duplicateKey(fields)));
    const filter = {
        userId,
        amount: { $in: [...new Set(candidates.map(({ fields }) => fields.amount))] },
        categoryId: { $in: [...new Set(candidates.map(({ fields }) => String(fields.categoryId)))] },
        $or: [...days].map((day) => ({ date: { $gte: new Date(day), $lt: new Date(day + UTC_DAY_MS) } })),
    };
    const cursor = Transaction.find(filter).select('title date type categoryId amount').session(session).lean().cursor();
    for await (const transaction of cursor) {
        const key = duplicateKey(transaction);
        if (wanted.has(key)) matches.add(key);
    }
    return matches;
}

export async function reviewTransactionCsv(records, userId, session = null) {
    const categories = await findCategories(userId, session);
    const reviews = records.map((record) => reviewRow(record, categories));
    const candidates = reviews.filter(({ fields }) => fields);
    const existing = await findExistingKeys(userId, candidates, session);
    const seen = new Set();
    const ready = [];

    for (const candidate of candidates) {
        const { fields, preview } = candidate;
        const key = duplicateKey(fields);
        if (existing.has(key) || seen.has(key)) {
            preview.status = 'duplicate';
            preview.message = existing.has(key) ? 'Likely duplicate of a saved transaction.' : 'Likely duplicate of an earlier CSV row.';
        } else {
            ready.push(candidate);
            seen.add(key);
        }
    }

    const rows = reviews.map(({ preview }) => preview);
    return {
        rows, ready,
        summary: { ready: ready.length, invalid: rows.length - candidates.length, duplicates: candidates.length - ready.length },
    };
}
