import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import AIConversation from '../models/AIConversation.js';
import Budget from '../models/Budget.js';
import BudgetSuggestionDismissal from '../models/BudgetSuggestionDismissal.js';
import Category from '../models/Category.js';
import Goal from '../models/Goal.js';
import MonthlySpendingSummary from '../models/MonthlySpendingSummary.js';
import MonthlySummaryJob from '../models/MonthlySummaryJob.js';
import Notification from '../models/Notification.js';
import PendingRegistration from '../models/PendingRegistration.js';
import RefreshToken from '../models/RefreshToken.js';
import RecurringReminderJob from '../models/RecurringReminderJob.js';
import RecurringTransaction from '../models/RecurringTransaction.js';
import Transaction from '../models/Transaction.js';
import User from '../models/User.js';
import { clearSessionCookies } from '../utils/session.js';
import { syncMonthlySummaryJob } from '../utils/monthlySummaries.js';
import { BCRYPT_COST, passwordError, publicUser, replacePassword, sessionVersionFilter } from '../utils/userAccount.js';

const currencyCodes = new Set(Intl.supportedValuesOf('currency'));
const relatedRecords = {
    categories: [Category, 'name type icon color isDefault createdAt updatedAt'],
    transactions: [Transaction, 'categoryId title amount type date description paymentMethod unusualSpending createdAt updatedAt'],
    budgets: [Budget, 'categoryId amount period startDate endDate alertsSent createdAt updatedAt'],
    budgetSuggestionDismissals: [BudgetSuggestionDismissal, 'categoryId month expiresAt createdAt'],
    recurringTransactions: [RecurringTransaction, 'categoryId title amount frequency nextDueDate active createdAt updatedAt'],
    goals: [Goal, 'title targetAmount currentAmount deadline status color createdAt updatedAt'],
    notifications: [Notification, 'title message type isRead deletedAt createdAt budgetId budgetPeriod calendarStart threshold transactionId recurringTransactionId recurringDueDate'],
    aiConversations: [AIConversation, 'title turns createdAt updatedAt'],
    monthlySpendingSummaries: [MonthlySpendingSummary, 'month incomePaise expensePaise netPaise hasTransactions summary createdAt updatedAt'],
    sessions: [RefreshToken, 'expiresAt -_id'],
};

function currentAccount(req) {
    return { _id: req.userId, ...sessionVersionFilter(req.sessionVersion) };
}

function readProfileFields(body) {
    const keys = Object.keys(body ?? {});
    if (!keys.length || keys.some((key) => !['name', 'currency', 'timezone', 'aiConsent', 'monthlySummaryConsent'].includes(key))) {
        return { message: 'Provide name, currency, timezone or a consent setting' };
    }
    const fields = {};
    for (const key of keys) {
        if (key === 'aiConsent' || key === 'monthlySummaryConsent') {
            if (typeof body[key] !== 'boolean') return { message: 'AI consent must be true or false' };
            fields[key] = body[key];
            continue;
        }
        if (typeof body[key] !== 'string' || !body[key].trim()) return { message: `Enter a valid ${key}` };
        fields[key] = body[key].trim();
    }
    if (fields.aiConsent === false) fields.monthlySummaryConsent = false;
    if (fields.name?.length > 60) return { message: 'Name must be between 1 and 60 characters' };
    if (fields.currency) {
        fields.currency = fields.currency.toUpperCase();
        if (!currencyCodes.has(fields.currency)) return { message: 'Enter a supported currency code, such as INR' };
    }
    if (fields.timezone) {
        const validFormat = /^(?:UTC|[A-Za-z][\w+.-]*(?:\/[\w+.-]+)+)$/i;
        const message = 'Enter a timezone such as Asia/Kolkata or UTC';
        if (fields.timezone.length > 64 || !validFormat.test(fields.timezone)) return { message };
        try {
            new Intl.DateTimeFormat('en', { timeZone: fields.timezone });
        } catch {
            return { message };
        }
    }
    return { fields };
}

async function verifyCurrentPassword(req, res) {
    const { currentPassword } = req.body ?? {};
    if (typeof currentPassword !== 'string' || !currentPassword || Buffer.byteLength(currentPassword) > 72) {
        res.status(400).json({ message: 'Enter your current password' });
        return null;
    }
    const filter = currentAccount(req);
    const user = await User.findOne(filter).select('+password');
    if (!user) {
        res.status(401).json({ message: 'Authentication required' });
        return null;
    }
    if (!await bcrypt.compare(currentPassword, user.password)) {
        res.status(403).json({ message: 'Current password is incorrect' });
        return null;
    }
    return { ...filter, password: user.password };
}

export async function updateProfile(req, res) {
    const { fields, message } = readProfileFields(req.body);
    if (message) return res.status(400).json({ message });
    const user = await mongoose.connection.transaction(async (session) => {
        const updated = await User.findOneAndUpdate(currentAccount(req), { $set: fields }, {
            returnDocument: 'after', runValidators: true, session,
        });
        if (updated && ('aiConsent' in fields || 'monthlySummaryConsent' in fields)) {
            await syncMonthlySummaryJob(updated, session);
        }
        return updated;
    });
    if (!user) return res.status(401).json({ message: 'Authentication required' });
    res.set('Cache-Control', 'no-store').json({ user: publicUser(user) });
}

export async function changePassword(req, res) {
    const { currentPassword, newPassword } = req.body ?? {};
    const message = passwordError(newPassword);
    if (message) return res.status(400).json({ message });
    if (currentPassword === newPassword) return res.status(400).json({ message: 'Choose a different new password' });

    const filter = await verifyCurrentPassword(req, res);
    if (!filter) return;
    const hash = await bcrypt.hash(newPassword, BCRYPT_COST);
    const changed = await mongoose.connection.transaction((session) => replacePassword(req.userId, filter, hash, session));
    if (!changed) return res.status(409).json({ message: 'Your account changed. Sign in again and retry.' });
    clearSessionCookies(res);
    console.info(JSON.stringify({ event: 'password_changed' }));
    res.sendStatus(204);
}

export async function exportAccount(req, res) {
    const session = await mongoose.startSession();
    session.startTransaction({ readConcern: { level: 'snapshot' } });
    try {
        const user = await User.findOne(currentAccount(req)).session(session);
        if (!user) return res.status(401).json({ message: 'Authentication required' });
        const metadata = {
            exportedAt: new Date(), amountUnit: 'paise', amountCurrency: 'INR',
            profile: { ...publicUser(user), createdAt: user.createdAt, updatedAt: user.updatedAt },
        };
        const owned = { userId: req.userId };
        const defaultCategories = await Category.find({ userId: null, isDefault: true })
            .select('name type icon color isDefault').session(session).lean();
        const includedDefaults = [];
        for (const category of defaultCategories) {
            const references = { ...owned, categoryId: category._id };
            if (await Transaction.exists(references).session(session) || await Budget.exists(references).session(session)) {
                includedDefaults.push(category);
            }
        }

        async function* json() {
            yield JSON.stringify(metadata).slice(0, -1);
            for (const [key, [Model, fields]] of Object.entries(relatedRecords)) {
                yield `,${JSON.stringify(key)}:[`;
                const records = Model.find(owned).select(fields).session(session).lean().cursor({ batchSize: 100 });
                let comma = '';
                try {
                    for await (const record of records) {
                        yield comma + JSON.stringify(record);
                        comma = ',';
                    }
                } finally {
                    await records.close();
                }
                yield ']';
            }
            await session.commitTransaction();
            yield `,"defaultCategories":${JSON.stringify(includedDefaults)}}`;
        }

        res.attachment('fintrack-export.json').type('application/json');
        await pipeline(Readable.from(json(), { objectMode: false }), res);
    } finally {
        await session.endSession();
    }
}

export async function deleteAccount(req, res) {
    const filter = await verifyCurrentPassword(req, res);
    if (!filter) return;
    const deleted = await mongoose.connection.transaction(async (session) => {
        const user = await User.findOneAndDelete(filter, { session }).select('email').lean();
        if (!user) return false;
        await MonthlySummaryJob.deleteOne({ _id: req.userId }, { session });
        await RecurringReminderJob.deleteMany({ userId: req.userId }, { session });
        for (const [Model] of Object.values(relatedRecords)) {
            await Model.deleteMany({ userId: req.userId }, { session });
        }
        await PendingRegistration.deleteMany({ email: user.email }, { session });
        return true;
    });
    if (!deleted) return res.status(409).json({ message: 'Your account changed. Sign in again and retry.' });
    clearSessionCookies(res);
    console.info(JSON.stringify({ event: 'account_deleted' }));
    res.sendStatus(204);
}
