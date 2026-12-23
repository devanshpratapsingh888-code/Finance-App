import Goal from '../models/Goal.js';
import Transaction from '../models/Transaction.js';
import { addMonths, monthKey } from './analyticsDates.js';

const unsupported = 'I can explain recorded income and spending, compare payment methods for this month or last month, compare spending between those months, or summarize your savings goals.';
const outOfRange = 'These totals are too large for FinTrack to report precisely.';
const otherMethod = 'Other payment methods';
const missingMethod = 'Payment method not recorded';
const paymentMethods = [
    { label: 'UPI', recorded: /^(?:upi(?:[\s-]+(?:payment|transfer|gpay|phonepe|bhim|paytm))?|g\s*pay|google\s*pay|phone\s*pe|bhim(?:\s+upi)?|paytm\s+upi)$/, question: /\b(?:upi|g\s*pay|google\s*pay|phone\s*pe|bhim)\b/ },
    { label: 'Cash', recorded: /^(?:cash(?:[\s-]+payment)?|in cash)$/, question: /\bcash\b/ },
    { label: 'Card', recorded: /^(?:(?:(?:credit|debit)[\s-]+)?card(?:[\s-]+payment)?|credit|debit)$/, question: /\bcards?\b/ },
    { label: 'Bank transfer', recorded: /^(?:bank[\s-]+transfer|net[\s-]*banking|imps|neft|rtgs|wire[\s-]+transfer)$/, question: /\b(?:bank[\s-]+transfers?|net[\s-]*banking|imps|neft|rtgs|wire[\s-]+transfers?)\b/ },
    { label: 'Wallet', recorded: /^(?:(?:digital|mobile|paytm)[\s-]+)?(?:wallet|e[\s-]*wallet)$/, question: /\b(?:wallets?|e[\s-]*wallets?)\b/ },
    { label: 'Cheque', recorded: /^(?:cheque|check)$/, question: /\bcheques?\b/ },
];
const listNames = new Intl.ListFormat('en', { type: 'conjunction' });

function classify(question) {
    if (/\bgoals?\b/.test(question)) return 'goals';
    if (/\b(compared?|comparison|more|less|higher|lower|changed|change)\b/.test(question) &&
        /\b(?:spend(?:ing)?|spent|expenses?|last month|previous month)\b/.test(question)) return 'comparison';
    if (/\b(?:spend(?:ing)?|spent|expenses?|income|earn(?:ed|ings)?|cash\s?flow)\b/.test(question) &&
        !/\b(?:spend|spent|spending)\s+(?:on|at)\b/.test(question)) {
        return /\b(?:last|previous) month\b/.test(question) ? 'previous' : 'current';
    }
    if (/^(?:and |what about |how about )?(?:this|last|previous) month[?!. ]*$/.test(question)) {
        return question.includes('this month') ? 'current' : 'previous';
    }
    return null;
}

function paymentQuestion(text) {
    const withoutCashflow = text.replace(/\bcash\s*flow\b/g, '');
    const names = paymentMethods.filter(({ question }) => question.test(withoutCashflow)).map(({ label }) => label);
    const asksForModes = /\b(?:payment (?:methods?|modes?|types?)|(?:modes?|methods?) of payments?|how did i pay)\b/.test(text);
    const asksAboutSpending = /\b(?:compare|pay|paid|paying|spend|spent|spending|expenses?|payments?)\b/.test(text);
    return asksForModes || names.length > 1 || (names.length === 1 && asksAboutSpending) ? names : null;
}

async function paymentFacts(userId, currentMonth, text, names) {
    const lastMonth = /\b(?:last|previous) month\b/.test(text);
    if (lastMonth && /\bthis month\b/.test(text)) {
        return { answer: 'I can compare payment methods for one month at a time. Ask about this month or last month.' };
    }
    const start = lastMonth ? addMonths(currentMonth, -1) : currentMonth;
    const period = lastMonth ? 'last month' : 'this month';
    const month = monthKey(start);
    const rows = await Transaction.aggregate([
        { $match: { userId, type: 'expense', date: { $gte: start, $lt: addMonths(start, 1) } } },
        { $project: { amount: 1, method: { $toLower: { $trim: { input: { $ifNull: ['$paymentMethod', ''] } } } } } },
        { $group: {
            _id: { $switch: {
                branches: [
                    { case: { $eq: ['$method', ''] }, then: missingMethod },
                    ...paymentMethods.map(({ label, recorded }) => ({
                        case: { $regexMatch: { input: '$method', regex: recorded } }, then: label,
                    })),
                ],
                default: otherMethod,
            } },
            paise: { $sum: '$amount' },
        } },
    ]);
    if (!rows.length) return { answer: `There is not enough data to answer. You have no recorded expenses for ${period}.` };
    if (rows.some(({ paise }) => !Number.isSafeInteger(paise))) return { answer: outOfRange };

    const totals = new Map(rows.map(({ _id, paise }) => [_id, paise]));
    const knownNames = paymentMethods.map(({ label }) => label).filter((label) => totals.has(label));
    const selected = names.length ? names : knownNames;
    const ranked = selected.map((label) => ({ label, month, paise: totals.get(label) ?? 0 }))
        .sort((a, b) => b.paise - a.paise);
    const caveat = totals.has(missingMethod) || totals.has(otherMethod)
        ? ' Some expenses have missing or unrecognized payment methods.'
        : '';

    let answer;
    const highest = ranked[0]?.paise ?? 0;
    if (!highest) {
        const methods = names.length ? listNames.format(names) : 'a recognized payment method';
        answer = `There is not enough data to answer. No recorded expenses are labeled with ${methods} for ${period}.`;
    } else if (ranked.length === 1) {
        answer = names.length
            ? `Here is your recorded ${ranked[0].label} spending for ${period}.`
            : `${ranked[0].label} was the only recognized payment method with recorded spending for ${period}.`;
    } else {
        const top = ranked.filter(({ paise }) => paise === highest).map(({ label }) => label);
        const scope = names.length ? 'of the requested methods' : 'among recognized payment methods';
        answer = top.length === 1
            ? `${top[0]} had the highest recorded spending ${period} ${scope}.`
            : `${listNames.format(top)} tied for the highest recorded spending ${period} ${scope}.`;
    }
    const additionalFigures = names.length ? [] : [otherMethod, missingMethod]
        .filter((label) => totals.has(label)).map((label) => ({ label, month, paise: totals.get(label) }));
    return { answer: answer + caveat, figures: [...ranked, ...additionalFigures] };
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
    const text = question.toLowerCase();
    if (/\b(?:today|yesterday|week|year|quarter|tomorrow|forecast|predict|budget|budgets|per category|by category|category|merchant)\b|\b(?:19|20)\d{2}\b/.test(text)) return { answer: unsupported };
    const methods = paymentQuestion(text);
    if (methods) return paymentFacts(userId, currentMonth, text, methods);
    const topic = classify(text);
    if (!topic) return { answer: unsupported };
    return topic === 'goals' ? goalFacts(userId) : monthFacts(userId, currentMonth, topic);
}
