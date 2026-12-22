import mongoose from 'mongoose';

export const BUDGET_PERIODS = ['weekly', 'monthly', 'yearly'];
const FIELDS = ['categoryId', 'amount', 'period', 'startDate', 'endDate'];

function parseDay(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

export function readBudgetInput(body, creating = false) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) return { message: 'Provide a budget object' };
    const keys = Object.keys(body);
    if (!keys.length || keys.some((key) => !FIELDS.includes(key))) return { message: 'Provide supported budget fields' };
    if (creating && FIELDS.some((key) => !Object.hasOwn(body, key))) {
        return { message: 'categoryId, amount, period, startDate and endDate are required' };
    }
    const fields = { ...body };
    if (Object.hasOwn(fields, 'categoryId') && !mongoose.isObjectIdOrHexString(fields.categoryId)) {
        return { status: 404, message: 'Expense category not found' };
    }
    if (Object.hasOwn(fields, 'amount') && (!Number.isSafeInteger(fields.amount) || fields.amount < 1)) {
        return { message: 'amount must be a positive integer in paise' };
    }
    if (Object.hasOwn(fields, 'period') && !BUDGET_PERIODS.includes(fields.period)) {
        return { message: 'period must be weekly, monthly or yearly' };
    }
    for (const name of ['startDate', 'endDate']) {
        if (!Object.hasOwn(fields, name)) continue;
        fields[name] = parseDay(fields[name]);
        if (!fields[name]) return { message: `${name} must be a valid YYYY-MM-DD date` };
    }
    return { fields };
}

export function overlapFilter({ startDate, endDate }) {
    return { startDate: { $lte: endDate }, endDate: { $gte: startDate } };
}

