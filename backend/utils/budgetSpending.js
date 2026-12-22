import Category from '../models/Category.js';
import Transaction from '../models/Transaction.js';

function periodWindow(day) {
    return [
        { $set: {
            anchor: { $min: ['$endDate', { $max: ['$startDate', day] }] },
            unit: { $switch: { branches: [
                { case: { $eq: ['$period', 'weekly'] }, then: 'week' },
                { case: { $eq: ['$period', 'monthly'] }, then: 'month' },
            ], default: 'year' } },
        } },
        { $set: { calendarStart: { $dateTrunc: { date: '$anchor', unit: '$unit', timezone: 'UTC', startOfWeek: 'monday' } } } },
        { $set: {
            periodStart: { $max: ['$startDate', '$calendarStart'] },
            periodEndExclusive: { $min: [
                { $dateAdd: { startDate: '$endDate', unit: 'day', amount: 1 } },
                { $dateAdd: { startDate: '$calendarStart', unit: '$unit', amount: 1 } },
            ] },
        } },
    ];
}

function periodTotals(userId) {
    return [
        { $lookup: {
            from: Transaction.collection.name,
            let: { category: '$categoryId', start: '$periodStart', end: '$periodEndExclusive' },
            pipeline: [
                { $match: { userId, type: 'expense', $expr: { $and: [
                    { $eq: ['$categoryId', '$$category'] },
                    { $gte: ['$date', '$$start'] },
                    { $lt: ['$date', '$$end'] },
                ] } } },
                { $group: { _id: null, spent: { $sum: '$amount' } } },
            ],
            as: 'spending',
        } },
        { $lookup: {
            from: Category.collection.name, localField: 'categoryId', foreignField: '_id', as: 'category',
            pipeline: [
                { $match: { type: 'expense', $or: [{ userId }, { userId: null, isDefault: true }] } },
                { $project: { name: 1 } },
            ],
        } },
        { $set: {
            periodEnd: { $dateSubtract: { startDate: '$periodEndExclusive', unit: 'day', amount: 1 } },
            spent: { $ifNull: [{ $first: '$spending.spent' }, 0] },
            categoryName: { $ifNull: [{ $first: '$category.name' }, 'Unknown category'] },
        } },
    ];
}

export function budgetSpendingPipeline(userId, day, filter = {}) {
    return [{ $match: { ...filter, userId } }, ...periodWindow(day), ...periodTotals(userId)];
}

export function affectedBudgetSpendingPipeline(userId, days) {
    const ordered = [...days].sort((a, b) => a.date - b.date);
    const categoryIds = [...new Map(days.map(({ categoryId }) => [categoryId.toString(), categoryId])).values()];
    return [
        { $match: { userId, categoryId: { $in: categoryIds },
            startDate: { $lte: ordered.at(-1).date }, endDate: { $gte: ordered[0].date } } },
        { $set: { affectedDays: { $filter: {
            input: { $literal: days }, as: 'entry',
            cond: { $and: [
                { $eq: ['$$entry.categoryId', '$categoryId'] },
                { $gte: ['$$entry.date', '$startDate'] },
                { $lte: ['$$entry.date', '$endDate'] },
            ] },
        } } } },
        { $unwind: '$affectedDays' },
        ...periodWindow('$affectedDays.date'),
        { $group: { _id: { budget: '$_id', window: '$calendarStart' }, budget: { $first: '$$ROOT' } } },
        { $replaceWith: '$budget' },
        ...periodTotals(userId),
    ];
}
