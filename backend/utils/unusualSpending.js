import { Types } from 'mongoose';
import Notification from '../models/Notification.js';
import Transaction from '../models/Transaction.js';

const MIN_EARLIER_EXPENSES = 5;

async function findBaselines(userId, transactionIds, session) {
    return Transaction.aggregate([
        { $match: { userId, type: 'expense', _id: { $in: transactionIds } } },
        { $lookup: {
            from: Transaction.collection.name,
            localField: 'categoryId',
            foreignField: 'categoryId',
            let: { date: '$date', createdAt: '$createdAt', id: '$_id' },
            pipeline: [
                { $match: { userId, type: 'expense', $expr: { $or: [
                    { $lt: ['$date', '$$date'] },
                    { $and: [
                        { $eq: ['$date', '$$date'] },
                        { $or: [
                            { $lt: ['$createdAt', '$$createdAt'] },
                            { $and: [{ $eq: ['$createdAt', '$$createdAt'] }, { $lt: ['$_id', '$$id'] }] },
                        ] },
                    ] },
                ] } } },
                { $project: { amount: 1 } },
                { $setWindowFields: {
                    sortBy: { amount: 1 },
                    output: {
                        rank: { $documentNumber: {} },
                        count: { $count: {}, window: { documents: ['unbounded', 'unbounded'] } },
                    },
                } },
                // One middle row for odd histories and both middle rows for even histories.
                { $match: { count: { $gte: MIN_EARLIER_EXPENSES },
                    $expr: { $lte: [{ $abs: { $subtract: [{ $multiply: ['$rank', 2] }, { $add: ['$count', 1] }] } }, 1] } } },
                { $project: { _id: 0, amount: 1, count: 1 } },
            ],
            as: 'middle',
        } },
        { $project: { middle: 1 } },
    ]).session(session);
}

function qualifyingFlag(transaction, middle) {
    if (!middle?.length) return null;
    const doubledMedian = BigInt(middle[0].amount) + BigInt(middle.at(-1).amount);
    // Four times the expense exceeds five times the doubled median, with no rounding at the cutoff.
    if (4n * BigInt(transaction.amount) <= 5n * doubledMedian) return null;
    return {
        active: true,
        medianPaise: Number((doubledMedian + 1n) / 2n),
        earlierExpenseCount: middle[0].count,
        dismissedAt: transaction.unusualSpending?.dismissedAt ?? null,
        feedback: transaction.unusualSpending?.feedback ?? null,
    };
}

export async function recordUnusualSpending(userId, transactions, session) {
    const expenses = transactions.filter(({ type }) => type === 'expense');
    const owner = new Types.ObjectId(userId);
    const baselines = expenses.length ? await findBaselines(owner, expenses.map(({ _id }) => _id), session) : [];
    const byTransaction = new Map(baselines.map(({ _id, middle }) => [String(_id), middle]));
    const updates = [];
    const notifications = [];
    const createdAt = new Date();

    for (const transaction of transactions) {
        const flag = qualifyingFlag(transaction, byTransaction.get(String(transaction._id)));
        if (flag) {
            transaction.unusualSpending = flag;
            notifications.push({ updateOne: {
                filter: { userId: owner, transactionId: transaction._id, type: 'unusual_spending' },
                update: { $setOnInsert: {
                    title: 'Unusual spending',
                    message: `“${transaction.title}” exceeded 2.5 times its category median. Review the expense in Transactions.`,
                    isRead: false, deletedAt: null, createdAt,
                } },
                upsert: true,
            } });
        } else if (transaction.unusualSpending?.active) {
            transaction.unusualSpending.active = false;
        } else {
            continue;
        }

        updates.push({ updateOne: {
            filter: { userId: owner, _id: transaction._id },
            update: { $set: { unusualSpending: transaction.unusualSpending } },
        } });
    }

    if (updates.length) await Transaction.bulkWrite(updates, { session, timestamps: false });
    if (notifications.length) await Notification.bulkWrite(notifications, { session, timestamps: false });
}
