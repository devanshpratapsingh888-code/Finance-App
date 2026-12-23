import mongoose from 'mongoose';
import Budget from '../models/Budget.js';
import BudgetSuggestionDismissal from '../models/BudgetSuggestionDismissal.js';
import Category from '../models/Category.js';
import Goal from '../models/Goal.js';
import Transaction from '../models/Transaction.js';
import User from '../models/User.js';
import { currentAnalyticsMonth } from '../utils/analyticsDates.js';
import { overlapFilter } from '../utils/budgetRules.js';
import { budgetSuggestionWindow, buildBudgetSuggestions } from '../utils/budgetSuggestions.js';
import { visibleCategoryScope } from '../utils/transactionInput.js';
import { lockUserWrites } from '../utils/userAccount.js';

export async function listBudgetSuggestions(req, res) {
    const userId = new mongoose.Types.ObjectId(req.userId);
    const user = await User.findById(userId).select('timezone').lean();
    if (!user) return res.status(401).json({ message: 'Authentication required' });
    const currentMonth = currentAnalyticsMonth(new Date(), user.timezone);
    const window = budgetSuggestionWindow(currentMonth);

    const [rows, goals, categories, budgets, dismissals] = await Promise.all([
        Transaction.aggregate([
            { $match: { userId, date: { $gte: window.historyStart, $lt: currentMonth } } },
            { $group: {
                _id: {
                    month: { $dateToString: { format: '%Y-%m', date: '$date', timezone: 'UTC' } },
                    type: '$type',
                    categoryId: { $cond: [{ $eq: ['$type', 'expense'] }, '$categoryId', null] },
                },
                paise: { $sum: '$amount' },
            } },
        ]),
        Goal.find({ userId, status: 'active' }).select('targetAmount currentAmount deadline').lean(),
        Category.find({ ...visibleCategoryScope(userId), type: 'expense' }).select('name').lean(),
        Budget.find({ userId, ...overlapFilter(window) }).select('categoryId').lean(),
        BudgetSuggestionDismissal.find({ userId, month: window.month }).select('categoryId').lean(),
    ]);

    try {
        res.json(buildBudgetSuggestions({
            currentMonth, rows, goals, categories,
            covered: new Set(budgets.map(({ categoryId }) => String(categoryId))),
            dismissed: new Set(dismissals.map(({ categoryId }) => String(categoryId))),
        }));
    } catch (error) {
        if (!(error instanceof RangeError)) throw error;
        res.status(422).json({ message: 'Recorded amounts exceed the supported range for suggestions.' });
    }
}

export async function dismissBudgetSuggestion(req, res) {
    const { categoryId } = req.params;
    if (!mongoose.isObjectIdOrHexString(categoryId)) return res.status(404).json({ message: 'Expense category not found' });
    const { month } = req.body ?? {};
    if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || Object.keys(req.body).length !== 1) {
        return res.status(400).json({ message: 'Provide the suggestion month in YYYY-MM format' });
    }

    const userId = new mongoose.Types.ObjectId(req.userId);
    const result = await mongoose.connection.transaction(async (session) => {
        if (!await lockUserWrites(userId, req.sessionVersion, session)) return { status: 401, message: 'Authentication required' };
        const user = await User.findById(userId).select('timezone').session(session).lean();
        const window = budgetSuggestionWindow(currentAnalyticsMonth(new Date(), user.timezone));
        if (month !== window.month) return { status: 409, message: 'That suggestion has expired. Refresh to see current suggestions.' };
        if (!await Category.exists({ _id: categoryId, type: 'expense', ...visibleCategoryScope(userId) }).session(session)) {
            return { status: 404, message: 'Expense category not found' };
        }
        await BudgetSuggestionDismissal.updateOne({ userId, categoryId, month }, {
            $setOnInsert: { expiresAt: window.expiresAt },
        }, { upsert: true, session });
        return { status: 204 };
    });
    if (result.message) return res.status(result.status).json({ message: result.message });
    res.sendStatus(204);
}
