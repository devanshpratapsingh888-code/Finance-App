import { Types } from 'mongoose';
import Category from '../models/Category.js';
import Transaction from '../models/Transaction.js';
import User from '../models/User.js';
import { addMonths, currentAnalyticsMonth } from '../utils/analyticsDates.js';
import { buildSpendingForecast } from '../utils/spendingForecast.js';

export async function predictions(req, res) {
    const userId = new Types.ObjectId(req.userId);
    const user = await User.findById(userId).select('timezone').lean();
    if (!user) return res.status(401).json({ message: 'Authentication required' });
    const currentMonth = currentAnalyticsMonth(new Date(), user.timezone);

    const rows = await Transaction.aggregate([
        { $match: { userId, type: 'expense', date: { $gte: addMonths(currentMonth, -3), $lt: currentMonth } } },
        { $group: {
            _id: { categoryId: '$categoryId', month: { $dateToString: { format: '%Y-%m', date: '$date', timezone: 'UTC' } } },
            paise: { $sum: '$amount' },
        } },
        { $lookup: {
            from: Category.collection.name,
            localField: '_id.categoryId',
            foreignField: '_id',
            pipeline: [
                { $match: { type: 'expense', $or: [{ userId }, { userId: null, isDefault: true }] } },
                { $project: { name: 1 } },
            ],
            as: 'category',
        } },
        { $project: {
            _id: 0, month: '$_id.month', paise: 1,
            categoryId: { $ifNull: [{ $first: '$category._id' }, null] },
            name: { $ifNull: [{ $first: '$category.name' }, 'Uncategorized'] },
        } },
    ]);

    try {
        return res.json(buildSpendingForecast(currentMonth, rows));
    } catch (error) {
        if (!(error instanceof RangeError)) throw error;
        return res.status(422).json({ message: 'Spending totals exceed the supported amount for a forecast.' });
    }
}
