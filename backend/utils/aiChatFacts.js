import Goal from '../models/Goal.js';
import Transaction from '../models/Transaction.js';
import { addMonths, monthKey } from './analyticsDates.js';

const unsupported = 'I can explain recorded income and spending for this month or last month, compare spending between those months, or summarize your savings goals.';
const outOfRange = 'These totals are too large for FinTrack to report precisely.';

function classify(question) {
    const text = question.toLowerCase();
    if (/\b(?:today|yesterday|week|year|quarter|tomorrow|forecast|predict|budget|budgets|per category|by category|category|merchant)\b|\b(?:19|20)\d{2}\b/.test(text)) return null;
    if (/\bgoals?\b/.test(text)) return 'goals';
    if (/\b(compared?|comparison|more|less|higher|lower|changed|change)\b/.test(text) &&
        /\b(?:spend(?:ing)?|spent|expenses?|last month|previous month)\b/.test(text)) return 'comparison';
    if (/\b(?:spend(?:ing)?|spent|expenses?|income|earn(?:ed|ings)?|cash\s?flow)\b/.test(text) &&
        !/\b(?:spend|spent|spending)\s+(?:on|at)\b/.test(text)) {
        return /\b(?:last|previous) month\b/.test(text) ? 'previous' : 'current';
    }
    if (/^(?:and |what about |how about )?(?:this|last|previous) month[?!. ]*$/.test(text)) {
        return text.includes('this month') ? 'current' : 'previous';
    }
    return null;
}

async function goalFacts(userId) {
    const [totals] = await Goal.aggregate([
        { $match: { userId } },
        { $group: { _id: null, saved: { $sum: '$currentAmount' }, target: { $sum: '$targetAmount' } } },
    ]);
    if (!totals) return { answer: 'There is not enough data to answer. You have no savings goals yet.' };
    if (![totals.saved, totals.target].every(Number.isSafeInteger)) return { answer: outOfRange };

    const progress = totals.saved === 0 ? 'no contributions' : totals.saved >= totals.target ? 'at or above combined target' : 'below combined target';
    return {
        figures: [{ label: 'Saved toward goals', paise: totals.saved }, { label: 'Combined goal target', paise: totals.target }],
        summary: { topic: 'savings goals', progress },
    };
}

async function monthFacts(userId, current, topic) {
    const previous = addMonths(current, -1);
    const start = topic === 'current' ? current : previous;
    const end = topic === 'previous' ? current : addMonths(current, 1);
    const rows = await Transaction.aggregate([
        { $match: { userId, date: { $gte: start, $lt: end } } },
        { $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$date', timezone: 'UTC' } },
            income: { $sum: { $cond: [{ $eq: ['$type', 'income'] }, '$amount', 0] } },
            expense: { $sum: { $cond: [{ $eq: ['$type', 'expense'] }, '$amount', 0] } },
        } },
    ]);

    if (topic === 'comparison') {
        const currentRow = rows.find((row) => row._id === monthKey(current));
        const previousRow = rows.find((row) => row._id === monthKey(previous));
        if (!currentRow || !previousRow) return { answer: 'There is not enough data to compare spending. Both months need recorded transactions.' };
        const change = currentRow.expense - previousRow.expense;
        if (![currentRow.expense, previousRow.expense, change].every(Number.isSafeInteger)) return { answer: outOfRange };
        return {
            figures: [
                { label: 'Recorded spending', paise: currentRow.expense, month: currentRow._id },
                { label: 'Recorded spending', paise: previousRow.expense, month: previousRow._id },
                { label: 'Change in spending', paise: change },
            ],
            summary: { topic: 'spending comparison', spending: change > 0 ? 'higher' : change < 0 ? 'lower' : 'unchanged' },
        };
    }

    const [row] = rows;
    const period = topic === 'previous' ? 'last month' : 'this month';
    if (!row) return { answer: `There is not enough data to answer. You have no recorded transactions for ${period}.` };
    const net = row.income - row.expense;
    if (![row.income, row.expense, net].every(Number.isSafeInteger)) return { answer: outOfRange };
    return {
        figures: [
            { label: 'Recorded income', paise: row.income, month: row._id },
            { label: 'Recorded spending', paise: row.expense, month: row._id },
            { label: 'Net cash flow', paise: net, month: row._id },
        ],
        summary: {
            topic: 'cash flow',
            period,
            hasIncome: row.income > 0,
            hasSpending: row.expense > 0,
            net: net > 0 ? 'positive' : net < 0 ? 'negative' : 'even',
        },
    };
}

export async function getAiChatFacts(userId, currentMonth, question) {
    const topic = classify(question);
    if (!topic) return { answer: unsupported };
    return topic === 'goals' ? goalFacts(userId) : monthFacts(userId, currentMonth, topic);
}
