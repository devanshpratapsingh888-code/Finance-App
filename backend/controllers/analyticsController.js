import mongoose from 'mongoose';
import Category from '../models/Category.js';
import Goal from '../models/Goal.js';
import Transaction from '../models/Transaction.js';
import User from '../models/User.js';
import {
    addMonths, chartRange, currentAnalyticsMonth, dateMatch, listChartMonths, monthKey, parseAnalyticsDates,
} from '../utils/analyticsDates.js';

export async function loadAnalyticsContext(req, res, next) {
    const dates = parseAnalyticsDates(req.query);
    if (dates.error) return res.status(400).json({ message: dates.error });

    const userId = new mongoose.Types.ObjectId(req.userId);
    const user = await User.findById(userId).select('timezone').lean();
    if (!user) return res.status(401).json({ message: 'Authentication required' });

    req.analytics = { userId, dates, currentMonth: currentAnalyticsMonth(new Date(), user.timezone) };
    next();
}

function groupCashflow(id) {
    return {
        $group: {
            _id: id,
            Income: { $sum: { $cond: [{ $eq: ['$type', 'income'] }, '$amount', 0] } },
            Expense: { $sum: { $cond: [{ $eq: ['$type', 'expense'] }, '$amount', 0] } },
        },
    };
}

function monthCashflow(userId, range) {
    return [
        { $match: { userId, date: dateMatch(range) } },
        groupCashflow({ $dateToString: { format: '%Y-%m', date: '$date', timezone: 'UTC' } }),
        { $sort: { _id: 1 } },
    ];
}

function totals(row) {
    const income = row?.Income ?? 0;
    const expense = row?.Expense ?? 0;
    return { income, expense, net: income - expense };
}

function withAmounts(month, amount) {
    return { ...month, Income: amount?.Income ?? 0, Expense: amount?.Expense ?? 0 };
}

function reportDates(dates, currentMonth) {
    return dates.from || dates.until ? dates : { from: currentMonth, until: addMonths(currentMonth, 1) };
}

export async function summary(req, res) {
    const { userId, dates, currentMonth } = req.analytics;
    const previousMonth = addMonths(currentMonth, -1);
    const nextMonth = addMonths(currentMonth, 1);
    const [rollups, goals] = await Promise.all([
        Transaction.aggregate([
            { $match: { userId } },
            { $facet: {
                allTime: [groupCashflow(null)],
                selected: [{ $match: { date: dateMatch(reportDates(dates, currentMonth)) } }, groupCashflow(null)],
                current: [{ $match: { date: { $gte: currentMonth, $lt: nextMonth } } }, groupCashflow(null)],
                previous: [{ $match: { date: { $gte: previousMonth, $lt: currentMonth } } }, groupCashflow(null)],
            } },
        ]),
        Goal.aggregate([
            { $match: { userId } },
            { $group: { _id: null, savings: { $sum: '$currentAmount' } } },
        ]),
    ]);

    const [rollup] = rollups;
    const current = totals(rollup.current[0]);
    const previous = totals(rollup.previous[0]);
    res.json({
        balance: totals(rollup.allTime[0]).net,
        savings: goals[0]?.savings ?? 0,
        ...totals(rollup.selected[0]),
        comparison: {
            current: { month: monthKey(currentMonth), ...current },
            previous: { month: monthKey(previousMonth), ...previous },
            change: {
                income: current.income - previous.income,
                expense: current.expense - previous.expense,
                net: current.net - previous.net,
            },
        },
    });
}

export async function monthly(req, res) {
    const { userId, dates, currentMonth } = req.analytics;
    const range = chartRange(dates, currentMonth);
    const months = listChartMonths(range);
    if (!months) return res.status(400).json({ message: 'Analytics range exceeds 1,200 months' });

    const rows = await Transaction.aggregate(monthCashflow(userId, range));
    const byMonth = new Map(rows.map((row) => [row._id, row]));
    res.json(months.map((month) => withAmounts(month, byMonth.get(month.month))));
}

export async function categories(req, res) {
    const { userId, dates, currentMonth } = req.analytics;
    const rows = await Transaction.aggregate([
        { $match: { userId, type: 'expense', date: dateMatch(reportDates(dates, currentMonth)) } },
        { $group: { _id: '$categoryId', value: { $sum: '$amount' } } },
        { $lookup: {
            from: Category.collection.name,
            localField: '_id',
            foreignField: '_id',
            pipeline: [
                { $match: { $or: [{ userId }, { userId: null, isDefault: true }] } },
                { $project: { name: 1 } },
            ],
            as: 'category',
        } },
        { $project: { _id: 0, categoryId: { $ifNull: [{ $first: '$category._id' }, null] },
            name: { $ifNull: [{ $first: '$category.name' }, 'Uncategorized'] }, value: 1 } },
        { $sort: { value: -1, name: 1, categoryId: 1 } },
    ]);
    res.json(rows);
}

export async function yearly(req, res) {
    const { userId, dates, currentMonth } = req.analytics;
    const range = chartRange(dates, currentMonth, true);
    const months = listChartMonths(range);
    if (!months) return res.status(400).json({ message: 'Analytics range exceeds 1,200 months' });

    const grouped = await Transaction.aggregate([
        ...monthCashflow(userId, range),
        { $group: {
            _id: { $substrBytes: ['$_id', 0, 4] },
            Income: { $sum: '$Income' },
            Expense: { $sum: '$Expense' },
            months: { $push: { month: '$_id', Income: '$Income', Expense: '$Expense' } },
        } },
    ]);
    const byYear = new Map(grouped.map((row) => [row._id, row]));
    const byMonth = new Map(grouped.flatMap((row) => row.months.map((month) => [month.month, month])));
    const years = new Map();
    for (const month of months) {
        const year = month.month.slice(0, 4);
        if (!years.has(year)) years.set(year, { year: Number(year), ...withAmounts({ name: year }, byYear.get(year)), months: [] });
        years.get(year).months.push(withAmounts(month, byMonth.get(month.month)));
    }
    res.json([...years.values()]);
}
