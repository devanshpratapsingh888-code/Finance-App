import mongoose from 'mongoose';

const REQUIRED_FIELDS = ['categoryId', 'title', 'amount', 'type', 'date'];
const OPTIONAL_FIELDS = ['description', 'paymentMethod'];
const FIELDS = new Set([...REQUIRED_FIELDS, ...OPTIONAL_FIELDS]);
const TYPES = ['income', 'expense'];
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:[0-5]\d)$/;

export function visibleCategoryScope(userId) {
    return { $or: [{ userId }, { userId: null, isDefault: true }] };
}

function parseDate(value, endOfDay = false) {
    if (typeof value !== 'string' || !(DATE_ONLY.test(value) || DATE_TIME.test(value))) return null;

    const day = value.slice(0, 10);
    const midnight = new Date(`${day}T00:00:00.000Z`);
    const date = new Date(value);
    if (!Number.isFinite(midnight.getTime()) || midnight.toISOString().slice(0, 10) !== day ||
        !Number.isFinite(date.getTime())) return null;

    if (endOfDay && DATE_ONLY.test(value)) date.setUTCHours(23, 59, 59, 999);
    return date;
}

function badRequest(message) {
    return { status: 400, message };
}

function invalidCategory() {
    return { status: 404, message: 'Category not found' };
}

export function parseTransactionBody(body, creating = false) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) return badRequest('Provide a transaction object');

    const keys = Object.keys(body);
    if (!keys.length) return badRequest('Provide transaction fields');
    if (keys.some((key) => !FIELDS.has(key))) return badRequest('Body contains an unsupported transaction field');
    if (creating && REQUIRED_FIELDS.some((key) => !Object.hasOwn(body, key))) {
        return badRequest('categoryId, title, amount, type, and date are required');
    }

    const fields = {};
    if (Object.hasOwn(body, 'categoryId')) {
        if (!mongoose.isObjectIdOrHexString(body.categoryId)) return invalidCategory();
        fields.categoryId = body.categoryId;
    }
    if (Object.hasOwn(body, 'title')) {
        if (typeof body.title !== 'string' || !body.title.trim() || body.title.trim().length > 100) {
            return badRequest('title must contain 1 to 100 characters');
        }
        fields.title = body.title.trim();
    }
    if (Object.hasOwn(body, 'amount')) {
        if (!Number.isSafeInteger(body.amount) || body.amount < 1) {
            return badRequest('amount must be a positive integer in paise');
        }
        fields.amount = body.amount;
    }
    if (Object.hasOwn(body, 'type')) {
        if (!TYPES.includes(body.type)) return badRequest('type must be income or expense');
        fields.type = body.type;
    }
    if (Object.hasOwn(body, 'date')) {
        const date = parseDate(body.date);
        if (!date) return badRequest('date must be a valid ISO date or timestamp');
        date.setUTCHours(0, 0, 0, 0);
        fields.date = date;
    }
    for (const key of OPTIONAL_FIELDS) {
        if (!Object.hasOwn(body, key)) continue;
        if (typeof body[key] !== 'string') return badRequest(`${key} must be a string`);
        fields[key] = body[key].trim();
    }
    return { fields };
}

function queryInteger(value) {
    if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
    const number = Number(value);
    return Number.isSafeInteger(number) ? number : null;
}

export function parseTransactionQuery(query, { paginate = true } = {}) {
    const filter = {};
    if (query.type !== undefined) {
        if (!TYPES.includes(query.type)) return badRequest('type must be income or expense');
        filter.type = query.type;
    }
    if (query.categoryId !== undefined) {
        if (!mongoose.isObjectIdOrHexString(query.categoryId)) return invalidCategory();
        filter.categoryId = query.categoryId;
    }

    const dates = {};
    for (const [key, operator] of [['from', '$gte'], ['to', '$lte']]) {
        if (query[key] === undefined) continue;
        const date = parseDate(query[key], key === 'to');
        if (!date) return badRequest(`${key} must be a valid ISO date or timestamp`);
        dates[operator] = date;
    }
    if (dates.$gte > dates.$lte) return badRequest('from must be on or before to');
    if (Object.keys(dates).length) filter.date = dates;

    const amounts = {};
    for (const [key, operator] of [['minAmount', '$gte'], ['maxAmount', '$lte']]) {
        if (query[key] === undefined) continue;
        const amount = queryInteger(query[key]);
        if (amount === null) return badRequest(`${key} must be a non-negative integer in paise`);
        amounts[operator] = amount;
    }
    if (amounts.$gte > amounts.$lte) return badRequest('minAmount must be less than or equal to maxAmount');
    if (Object.keys(amounts).length) filter.amount = amounts;

    if (query.search !== undefined) {
        if (typeof query.search !== 'string' || query.search.includes('\0')) {
            return badRequest('search must be a valid text string');
        }
        const escaped = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (escaped) {
            const literal = new RegExp(escaped, 'i');
            filter.$or = [{ title: literal }, { description: literal }];
        }
    }

    if (!paginate) return { filter };

    const page = query.page === undefined ? 1 : queryInteger(query.page);
    const limit = query.limit === undefined ? 20 : queryInteger(query.limit);
    if (!page) return badRequest('page must be a positive integer');
    if (!limit || limit > 50) return badRequest('limit must be between 1 and 50');
    const skip = (page - 1) * limit;
    if (!Number.isSafeInteger(skip)) return badRequest('page is out of range');
    return { filter, skip, limit };
}
