import mongoose from 'mongoose';
import Budget from '../models/Budget.js';
import Category from '../models/Category.js';
import Notification from '../models/Notification.js';
import { overlapFilter, readBudgetInput } from '../utils/budgetRules.js';
import { budgetSpendingPipeline } from '../utils/budgetSpending.js';
import { lockUserWrites } from '../utils/userAccount.js';

const NOT_FOUND = { status: 404, message: 'Budget not found' };
const NOT_AUTHENTICATED = { status: 401, message: 'Authentication required' };

function sendError(res, { status = 400, message }) {
    return res.status(status).json({ message });
}

async function checkSchedule(userId, budget, session, exceptId) {
    if (budget.startDate > budget.endDate) return { message: 'Start date must be on or before end date' };

    const category = await Category.findOne({ _id: budget.categoryId, type: 'expense',
        $or: [{ userId }, { userId: null, isDefault: true }] }).session(session);
    if (!category) return { status: 404, message: 'Expense category not found' };

    const overlap = await Budget.exists({ userId, categoryId: category._id, ...overlapFilter(budget),
        ...(exceptId ? { _id: { $ne: exceptId } } : {}) }).session(session);
    if (overlap) return { status: 409, message: 'A budget for this category already overlaps these dates' };

    if (!category.isDefault) {
        // Coordinate with category deletion and type changes in the same transaction.
        await Category.updateOne({ _id: category._id, userId }, { $inc: { __v: 1 } }, { session });
    }
}

async function readBudgets(userId, budgetId) {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const match = budgetId ? { _id: new mongoose.Types.ObjectId(budgetId) } : {};
    const rows = await Budget.aggregate([
        ...budgetSpendingPipeline(userId, today, match),
        { $sort: { startDate: -1, _id: -1 } },
        { $lookup: {
            from: Notification.collection.name, localField: '_id', foreignField: 'budgetId',
            let: { cycle: '$calendarStart', period: '$period' },
            pipeline: [
                { $match: { userId, type: 'budget_threshold', $expr: { $and: [
                    { $eq: ['$calendarStart', '$$cycle'] },
                    { $eq: ['$budgetPeriod', '$$period'] },
                ] } } },
                { $project: { threshold: 1, _id: 0 } },
            ],
            as: 'thresholdNotifications',
        } },
    ]);
    const resets = [];
    const budgets = rows.map((row) => {
        const { _id, categoryId, categoryName, amount, period, startDate, endDate, periodStart, periodEnd, spent,
            alertPeriodStart, alertsSent = [], thresholdNotifications, createdAt, updatedAt } = row;
        const sameWindow = alertPeriodStart?.getTime() === periodStart.getTime();
        const sent = [...new Set([
            ...(sameWindow ? alertsSent : []), ...thresholdNotifications.map(({ threshold }) => threshold),
        ])].sort((a, b) => a - b);
        if (!sameWindow || sent.join() !== alertsSent.join()) {
            resets.push({ updateOne: {
                filter: { _id, userId, categoryId, startDate, endDate, period, amount, alertsSent,
                    alertPeriodStart: alertPeriodStart ?? null },
                update: { $set: { alertPeriodStart: periodStart, alertsSent: sent } },
                timestamps: false,
            } });
        }
        return {
            id: _id.toString(), userId, categoryId, categoryName, amount, period, startDate, endDate, periodStart, periodEnd,
            alertsSent: sent, status: today < startDate ? 'upcoming' : today > endDate ? 'ended' : 'active',
            spent, remaining: amount - spent, percentage: (spent / amount) * 100, createdAt, updatedAt,
        };
    });
    if (resets.length) await Budget.bulkWrite(resets, { ordered: false });
    return budgets;
}

export async function listBudgets(req, res) {
    const userId = new mongoose.Types.ObjectId(req.userId);
    res.json({ budgets: await readBudgets(userId) });
}

export async function getBudget(req, res) {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return sendError(res, NOT_FOUND);
    const userId = new mongoose.Types.ObjectId(req.userId);
    const [budget] = await readBudgets(userId, req.params.id);
    if (!budget) return sendError(res, NOT_FOUND);
    res.json({ budget });
}

export async function createBudget(req, res) {
    const input = readBudgetInput(req.body, true);
    if (input.message) return sendError(res, input);

    const userId = new mongoose.Types.ObjectId(req.userId);
    const result = await mongoose.connection.transaction(async (session) => {
        if (!await lockUserWrites(userId, req.sessionVersion, session)) return NOT_AUTHENTICATED;
        const error = await checkSchedule(userId, input.fields, session);
        if (error) return error;
        const [budget] = await Budget.create([{ ...input.fields, userId }], { session });
        return { id: budget._id };
    });
    if (result.message) return sendError(res, result);
    const [budget] = await readBudgets(userId, result.id);
    if (!budget) return sendError(res, NOT_FOUND);
    res.status(201).json({ budget });
}

export async function updateBudget(req, res) {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return sendError(res, NOT_FOUND);
    const userId = new mongoose.Types.ObjectId(req.userId);
    const owned = { _id: req.params.id, userId };
    const input = readBudgetInput(req.body);
    const result = await mongoose.connection.transaction(async (session) => {
        if (!await lockUserWrites(userId, req.sessionVersion, session)) return NOT_AUTHENTICATED;
        const current = await Budget.findOne(owned).session(session).lean();
        if (!current) return NOT_FOUND;
        if (input.message) return input;

        const error = await checkSchedule(userId, { ...current, ...input.fields }, session, current._id);
        if (error) return error;
        const changed = Object.entries(input.fields).some(([key, value]) => String(current[key]) !== String(value));
        if (changed) {
            await Budget.updateOne(owned, { $set: { ...input.fields, alertsSent: [], alertPeriodStart: null } }, {
                session, runValidators: true,
            });
        }
        return { id: current._id };
    });
    if (result.message) return sendError(res, result);
    const [budget] = await readBudgets(userId, result.id);
    if (!budget) return sendError(res, NOT_FOUND);
    res.json({ budget });
}

export async function deleteBudget(req, res) {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return sendError(res, NOT_FOUND);
    const { deletedCount } = await Budget.deleteOne({ _id: req.params.id, userId: req.userId });
    if (!deletedCount) return sendError(res, NOT_FOUND);
    res.sendStatus(204);
}
