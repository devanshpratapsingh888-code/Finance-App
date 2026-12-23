import mongoose from 'mongoose';
import Notification from '../models/Notification.js';
import RecurringReminderJob from '../models/RecurringReminderJob.js';
import RecurringTransaction from '../models/RecurringTransaction.js';
import { DAY_MS, firstUpcomingDate } from './recurringExpenses.js';

const dateLabel = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' });
const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const amountLabel = (paise) => inr.formatToParts(Math.floor(paise / 100))
    .map((part) => part.type === 'fraction' ? String(paise % 100).padStart(2, '0') : part.value).join('');

export const reminderTime = (dueDate) => new Date(+dueDate - DAY_MS);

async function processJob({ _id, userId }, now) {
    await mongoose.connection.transaction(async (session) => {
        const owned = { _id, userId };
        const job = await RecurringReminderJob.findOne({ ...owned, runAt: { $lte: now } }).session(session).lean();
        if (!job) return;
        const schedule = await RecurringTransaction.findOne({ ...owned, active: true }).session(session).lean();
        if (!schedule) {
            await RecurringReminderJob.deleteOne(owned, { session });
            return;
        }

        const dueDate = firstUpcomingDate(schedule.nextDueDate, schedule, now);
        if (+dueDate !== +schedule.nextDueDate) {
            await RecurringTransaction.updateOne(owned, { $set: { nextDueDate: dueDate } }, { session });
        }

        const reminderAt = reminderTime(dueDate);
        if (reminderAt <= now && now < dueDate) {
            await Notification.updateOne({
                userId, type: 'recurring_reminder', recurringTransactionId: _id, recurringDueDate: dueDate,
            }, { $setOnInsert: {
                title: 'Recurring expense reminder',
                message: `${schedule.title} is expected on ${dateLabel.format(dueDate)}. Estimated amount ${amountLabel(schedule.amount)}.`,
                createdAt: now, isRead: false, deletedAt: null,
            } }, { upsert: true, session, timestamps: false });
        }

        // Keep the current due date visible until the end of its calendar day.
        const runAt = reminderAt <= now ? new Date(+dueDate + DAY_MS) : reminderAt;
        await RecurringReminderJob.updateOne({ ...owned, runAt: job.runAt }, { $set: { runAt } }, { session });
    });
}

export async function processRecurringReminders(now = new Date(), userId) {
    const jobs = await RecurringReminderJob.find({ ...(userId ? { userId } : {}), runAt: { $lte: now } })
        .select('_id userId').sort({ runAt: 1, _id: 1 }).limit(50).lean();
    let failed = 0;
    for (const job of jobs) {
        try {
            await processJob(job, now);
        } catch {
            failed += 1;
            console.warn('A recurring expense reminder will be retried.');
        }
    }
    return { checked: jobs.length, failed };
}
