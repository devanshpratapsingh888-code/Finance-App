import mongoose from 'mongoose';
import MonthlySpendingSummary from '../models/MonthlySpendingSummary.js';
import MonthlySummaryJob from '../models/MonthlySummaryJob.js';
import Transaction from '../models/Transaction.js';
import User from '../models/User.js';
import { AiServiceError, cloudflareConfig, generateChatExplanation } from '../services/aiService.js';
import { addMonths, currentAnalyticsMonth, monthKey } from './analyticsDates.js';
import { reserveAiAttempt } from './aiQuota.js';

const MAX_JOBS = 8;
const consentFilter = (userId) => ({ _id: userId, aiConsent: true, monthlySummaryConsent: true });

export async function syncMonthlySummaryJob(user, session) {
    if (user.aiConsent && user.monthlySummaryConsent) {
        const now = new Date();
        const month = monthKey(addMonths(currentAnalyticsMonth(now, user.timezone), -1));
        await MonthlySummaryJob.updateOne({ _id: user._id }, {
            $setOnInsert: { month, runAt: now },
        }, { upsert: true, session });
    } else {
        await MonthlySummaryJob.deleteOne({ _id: user._id }, { session });
    }
}

export async function monthlyCashflow(userId, month, session) {
    const result = Transaction.aggregate([
        { $match: { userId: new mongoose.Types.ObjectId(userId), date: { $gte: month, $lt: addMonths(month, 1) } } },
        { $group: { _id: '$type', paise: { $sum: '$amount' } } },
    ]);
    if (session) result.session(session);
    const totals = await result;
    const incomePaise = totals.find(({ _id }) => _id === 'income')?.paise ?? 0;
    const expensePaise = totals.find(({ _id }) => _id === 'expense')?.paise ?? 0;
    if (![incomePaise, expensePaise].every(Number.isSafeInteger)) throw new RangeError('Monthly totals exceed the supported amount');
    return { incomePaise, expensePaise, netPaise: incomePaise - expensePaise, hasTransactions: Boolean(totals.length) };
}

function calculatedSummary({ netPaise, hasTransactions }) {
    if (!hasTransactions) return 'There were no recorded transactions this month.';
    if (netPaise > 0) return 'Recorded income exceeded recorded spending this month.';
    if (netPaise < 0) return 'Recorded spending exceeded recorded income this month.';
    return 'Recorded income and spending were equal this month.';
}

async function saveSummary(userId, now) {
    return mongoose.connection.transaction(async (session) => {
        const job = await MonthlySummaryJob.findOne({ _id: userId, runAt: { $lte: now } }).session(session).lean();
        if (!job) return null;
        const user = await User.findOne(consentFilter(userId)).select('timezone').session(session).lean();
        if (!user) {
            await MonthlySummaryJob.deleteOne({ _id: userId }, { session });
            return null;
        }
        const currentMonth = currentAnalyticsMonth(now, user.timezone);
        const { month } = job;
        const closedMonth = new Date(`${month}-01T00:00:00.000Z`);
        const owned = { userId, month };
        // Noon UTC on the first is after the calendar month has rolled over in every timezone.
        const firstSafeRun = (start) => {
            const date = addMonths(start, 1);
            date.setUTCHours(12);
            return date;
        };
        if (closedMonth >= currentMonth) {
            await MonthlySummaryJob.updateOne({ _id: userId }, { $set: { runAt: firstSafeRun(closedMonth) } }, { session });
            return null;
        }

        const nextMonth = addMonths(closedMonth, 1);
        const nextRun = nextMonth < currentMonth ? now : firstSafeRun(nextMonth);
        await MonthlySummaryJob.updateOne({ _id: userId, runAt: job.runAt }, {
            $set: { month: monthKey(nextMonth), runAt: nextRun },
        }, { session });
        if (await MonthlySpendingSummary.exists(owned).session(session)) return null;

        const figures = await monthlyCashflow(userId, closedMonth, session);
        const [summary] = await MonthlySpendingSummary.create([{
            ...owned, ...figures, summary: calculatedSummary(figures),
        }], { session });
        return summary;
    });
}

async function enrichSummary(document, config) {
    if (!config || !document?.hasTransactions) return;
    const { userId, month, incomePaise, expensePaise } = document;
    const eligible = consentFilter(userId);
    try {
        // The committed summary is the claim. Retries retain its calculated version and never re-send it.
        await reserveAiAttempt(eligible);
        const summary = await generateChatExplanation(config, { month, incomePaise, expensePaise });
        if (await User.exists(eligible)) await MonthlySpendingSummary.updateOne({ userId, month }, { $set: { summary } });
    } catch (error) {
        if (!(error instanceof AiServiceError)) throw error;
    }
}

export async function processMonthlySummaries(now = new Date()) {
    const jobs = await MonthlySummaryJob.find({ runAt: { $lte: now } }).select('_id')
        .sort({ runAt: 1, _id: 1 }).limit(MAX_JOBS).lean();
    const config = cloudflareConfig();
    let generated = 0;
    let failed = 0;
    for (let index = 0; index < jobs.length; index += 2) {
        const results = await Promise.allSettled(jobs.slice(index, index + 2).map(async ({ _id }) => {
            const summary = await saveSummary(_id, now);
            if (!summary) return false;
            await enrichSummary(summary, config);
            return true;
        }));
        generated += results.filter(({ status, value }) => status === 'fulfilled' && value).length;
        failed += results.filter(({ status }) => status === 'rejected').length;
    }
    if (failed) console.warn('Some monthly summaries could not be processed.');
    return { checked: jobs.length, generated, failed };
}
