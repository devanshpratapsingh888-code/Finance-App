import mongoose from 'mongoose';
import RecurringReminderJob from '../models/RecurringReminderJob.js';
import RecurringTransaction from '../models/RecurringTransaction.js';
import Transaction from '../models/Transaction.js';
import { DAY_MS, detectRecurringExpenses, utcDay } from '../utils/recurringExpenses.js';
import { reminderTime } from '../utils/recurringReminders.js';
import { lockUserWrites } from '../utils/userAccount.js';

const HISTORY_YEARS = 4;
const HISTORY_LIMIT = 5000;
const AUTH_REQUIRED = { status: 401, message: 'Authentication required' };
const NOT_FOUND = { status: 404, message: 'Recurring expense not found' };

async function candidates(userId, now, session) {
    const start = new Date(utcDay(now));
    start.setUTCFullYear(start.getUTCFullYear() - HISTORY_YEARS);
    const query = Transaction.find({
        userId, type: 'expense', date: { $gte: start, $lt: new Date(utcDay(now) + DAY_MS) },
    }).select('categoryId title amount date -_id').sort({ date: -1, _id: -1 }).limit(HISTORY_LIMIT).lean();
    if (session) query.session(session);
    return detectRecurringExpenses(await query, now);
}

function scheduleResponse({ _id, title, amount, frequency, nextDueDate, active }) {
    return { id: String(_id), title, amount, frequency, nextDueDate, active };
}

export async function listRecurring(req, res) {
    const userId = req.userId;
    const [schedules, suggestions] = await Promise.all([
        RecurringTransaction.find({ userId }).sort({ active: -1, nextDueDate: 1, _id: 1 }).lean(),
        candidates(userId, new Date()),
    ]);
    const confirmed = new Set(schedules.map(({ patternKey }) => patternKey));
    res.json({
        schedules: schedules.map(scheduleResponse),
        suggestions: suggestions.filter(({ patternKey }) => !confirmed.has(patternKey))
            .map(({ patternKey, title, amount, frequency, nextDueDate, occurrences }) =>
                ({ patternKey, title, amount, frequency, nextDueDate, occurrences })),
    });
}

export async function confirmRecurring(req, res) {
    const { patternKey } = req.body ?? {};
    if (typeof patternKey !== 'string' || !/^[a-f\d]{64}$/.test(patternKey) || Object.keys(req.body).length !== 1) {
        return res.status(400).json({ message: 'Choose a current recurring expense suggestion.' });
    }

    const userId = req.userId;
    const result = await mongoose.connection.transaction(async (session) => {
        if (!await lockUserWrites(userId, req.sessionVersion, session)) return AUTH_REQUIRED;
        const saved = await RecurringTransaction.findOne({ userId, patternKey }).session(session).lean();
        if (saved) {
            return saved.active ? { status: 200, schedule: saved } : { status: 409, message: 'Reminders were stopped for this expense.' };
        }
        const now = new Date();
        const suggestion = (await candidates(userId, now, session)).find((item) => item.patternKey === patternKey);
        if (!suggestion) return NOT_FOUND;
        const { occurrences: _occurrences, ...fields } = suggestion;
        const [schedule] = await RecurringTransaction.create([{ ...fields, userId }], { session });
        await RecurringReminderJob.create([{
            _id: schedule._id, userId, runAt: reminderTime(schedule.nextDueDate),
        }], { session });
        return { status: 201, schedule };
    });
    if (result.message) return res.status(result.status).json({ message: result.message });
    res.status(result.status).json({ schedule: scheduleResponse(result.schedule) });
}

export async function stopRecurring(req, res) {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(NOT_FOUND.status).json({ message: NOT_FOUND.message });
    const userId = req.userId;
    const owned = { _id: req.params.id, userId };
    const result = await mongoose.connection.transaction(async (session) => {
        if (!await lockUserWrites(userId, req.sessionVersion, session)) return AUTH_REQUIRED;
        const schedule = await RecurringTransaction.findOneAndUpdate(owned, {
            $set: { active: false },
        }, { returnDocument: 'after', session }).lean();
        if (!schedule) return NOT_FOUND;
        await RecurringReminderJob.deleteOne(owned, { session });
        return { status: 200, schedule };
    });
    if (result.message) return res.status(result.status).json({ message: result.message });
    res.json({ schedule: scheduleResponse(result.schedule) });
}
