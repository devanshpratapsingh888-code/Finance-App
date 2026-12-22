import mongoose from 'mongoose';
import Budget from '../models/Budget.js';
import Notification from '../models/Notification.js';
import { affectedBudgetSpendingPipeline } from './budgetSpending.js';

const BUDGET_THRESHOLDS = [80, 90, 100];
const periodDate = new Intl.DateTimeFormat('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

export async function recordBudgetAlerts(userId, transactions, session) {
    const owner = new mongoose.Types.ObjectId(userId);
    const affectedDays = new Map();
    for (const { categoryId, date, type } of transactions) {
        if (type !== 'expense') continue;
        const day = new Date(date);
        day.setUTCHours(0, 0, 0, 0);
        affectedDays.set(`${categoryId}/${day.toISOString()}`, { categoryId, date: day });
    }
    if (!affectedDays.size) return;
    const affectedBudgets = await Budget.aggregate(affectedBudgetSpendingPipeline(owner, [...affectedDays.values()])).session(session);

    const createdAt = new Date();
    const operations = [];
    for (const budget of affectedBudgets) {
        const used = budget.spent / budget.amount;
        const spendingWindow = periodDate.formatRange(budget.periodStart, budget.periodEnd);
        for (const threshold of BUDGET_THRESHOLDS) {
            if (used < threshold / 100) break;
            operations.push({
                updateOne: {
                    filter: {
                        userId: owner, type: 'budget_threshold', budgetId: budget._id,
                        budgetPeriod: budget.period, calendarStart: budget.calendarStart, threshold,
                    },
                    update: {
                        $setOnInsert: {
                            title: `${budget.categoryName} budget reached ${threshold}%`,
                            message: `Your ${budget.period} spending window is ${spendingWindow}.`,
                            createdAt, isRead: false, deletedAt: null,
                        },
                    },
                    upsert: true,
                },
            });
        }
    }

    if (operations.length) await Notification.bulkWrite(operations, { session, timestamps: false });
}
