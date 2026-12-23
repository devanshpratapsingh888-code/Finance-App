import { Types } from 'mongoose';
import Notification from '../models/Notification.js';
import Transaction from '../models/Transaction.js';

const MIN_EARLIER_EXPENSES = 5;

class AmountHeap {
    constructor(precedes) {
        this.values = [];
        this.precedes = precedes;
    }

    get size() { return this.values.length; }
    get first() { return this.values[0]; }

    add(value) {
        const { values, precedes } = this;
        let index = values.length;
        values.push(value);
        while (index > 0) {
            const parent = Math.floor((index - 1) / 2);
            if (!precedes(value, values[parent])) break;
            values[index] = values[parent];
            index = parent;
        }
        values[index] = value;
    }

    takeFirst() {
        const { values, precedes } = this;
        const first = values[0];
        const last = values.pop();
        if (!values.length) return first;

        let index = 0;
        while (2 * index + 1 < values.length) {
            let child = 2 * index + 1;
            if (child + 1 < values.length && precedes(values[child + 1], values[child])) child++;
            if (!precedes(values[child], last)) break;
            values[index] = values[child];
            index = child;
        }
        values[index] = last;
        return first;
    }
}

async function findBaselines(userId, expenses, session) {
    const lastDateByCategory = new Map();
    const remaining = new Set();
    for (const { _id, categoryId, date } of expenses) {
        const category = String(categoryId);
        const previous = lastDateByCategory.get(category);
        if (!previous || date > previous) lastDateByCategory.set(category, date);
        remaining.add(String(_id));
    }

    const bounds = Array.from(lastDateByCategory, ([categoryId, date]) => ({ categoryId, date: { $lte: date } }));
    const cursor = Transaction.find({ userId, type: 'expense', $or: bounds })
        .sort({ categoryId: 1, date: 1, createdAt: 1, _id: 1 }).select('categoryId amount')
        .maxTimeMS(15_000).session(session).lean().cursor({ batchSize: 500 });
    const baselines = new Map();
    let currentCategory;
    let lower;
    let upper;
    try {
        for await (const row of cursor) {
            const category = String(row.categoryId);
            if (category !== currentCategory) {
                currentCategory = category;
                lower = new AmountHeap((first, second) => first > second);
                upper = new AmountHeap((first, second) => first < second);
            }

            // Read the median before adding the current row so it uses only earlier records.
            const id = String(row._id);
            if (remaining.delete(id)) {
                const count = lower.size + upper.size;
                if (count >= MIN_EARLIER_EXPENSES) {
                    const otherMiddle = lower.size === upper.size ? upper.first : lower.first;
                    baselines.set(id, { count, doubledMedian: BigInt(lower.first) + BigInt(otherMiddle) });
                }
                if (!remaining.size) break;
            }

            if (!lower.size || row.amount <= lower.first) lower.add(row.amount);
            else upper.add(row.amount);
            if (lower.size > upper.size + 1) upper.add(lower.takeFirst());
            else if (upper.size > lower.size) lower.add(upper.takeFirst());
        }
    } finally {
        await cursor.close();
    }
    return baselines;
}

function qualifyingFlag(transaction, baseline) {
    if (!baseline) return null;
    const { count, doubledMedian } = baseline;
    // Four times the expense exceeds five times the doubled median, with no rounding at the cutoff.
    if (4n * BigInt(transaction.amount) <= 5n * doubledMedian) return null;
    return {
        active: true,
        medianPaise: Number((doubledMedian + 1n) / 2n),
        earlierExpenseCount: count,
        dismissedAt: transaction.unusualSpending?.dismissedAt ?? null,
        feedback: transaction.unusualSpending?.feedback ?? null,
    };
}

export async function recordUnusualSpending(userId, transactions, session) {
    const expenses = transactions.filter(({ type }) => type === 'expense');
    const owner = new Types.ObjectId(userId);
    const baselines = expenses.length ? await findBaselines(owner, expenses, session) : new Map();
    const updates = [];
    const notifications = [];
    const createdAt = new Date();

    for (const transaction of transactions) {
        const flag = qualifyingFlag(transaction, baselines.get(String(transaction._id)));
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
