import mongoose from 'mongoose';
import Goal, { GOAL_COLORS, GOAL_TITLE_LIMIT } from '../models/Goal.js';
import Notification from '../models/Notification.js';
import { lockUserWrites } from '../utils/userAccount.js';

const EDITABLE_FIELDS = ['title', 'targetAmount', 'deadline', 'color'];
const returnUpdated = { returnDocument: 'after', updatePipeline: true };

function sendNotFound(res) {
    return res.status(404).json({ message: 'Goal not found' });
}

function goalFilter(req) {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) return null;
    return { _id: req.params.id, userId: req.userId };
}

function toResponse({ _id, title, targetAmount, currentAmount, deadline, status, color, createdAt, updatedAt }) {
    return { id: _id.toString(), title, targetAmount, currentAmount, deadline, status, color, createdAt, updatedAt };
}

function isPositivePaise(value) {
    return Number.isSafeInteger(value) && value > 0;
}

function readGoalInput(body, creating = false) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) return { message: 'Provide a goal object' };
    const keys = Object.keys(body);
    if (!keys.length || keys.some((key) => !EDITABLE_FIELDS.includes(key))) {
        return { message: 'Provide supported goal fields' };
    }

    const fields = { ...body };
    if (creating || Object.hasOwn(fields, 'title')) {
        const title = typeof fields.title === 'string' ? fields.title.trim() : '';
        if (!title || title.length > GOAL_TITLE_LIMIT) {
            return { message: `Title must be between 1 and ${GOAL_TITLE_LIMIT} characters` };
        }
        fields.title = title;
    }
    if ((creating || Object.hasOwn(fields, 'targetAmount')) && !isPositivePaise(fields.targetAmount)) {
        return { message: 'targetAmount must be a positive integer in paise' };
    }
    if (Object.hasOwn(fields, 'deadline') && fields.deadline !== null) {
        const day = fields.deadline;
        const message = 'deadline must be a valid YYYY-MM-DD date or null';
        if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return { message };
        const date = new Date(`${day}T00:00:00.000Z`);
        if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day) return { message };
        fields.deadline = date;
    }
    if (Object.hasOwn(fields, 'color') && !GOAL_COLORS.includes(fields.color)) {
        return { message: `color must be one of: ${GOAL_COLORS.join(', ')}` };
    }
    return { fields };
}

const completionStage = {
    $set: { status: { $cond: [{ $gte: ['$currentAmount', '$targetAmount'] }, 'completed', 'active'] } },
};

async function updateAndNotify(filter, updateStage) {
    return mongoose.connection.transaction(async (session) => {
        const previous = await Goal.findOne(filter).select('status').session(session).lean();
        if (!previous) return null;
        const goal = await Goal.findOneAndUpdate(filter, [updateStage, completionStage], { ...returnUpdated, session });
        if (previous.status !== 'completed' && goal.status === 'completed') {
            await Notification.create([{
                userId: filter.userId,
                type: 'goal_completed',
                title: 'Savings goal completed',
                message: `You reached your savings target for ${goal.title}.`,
            }], { session });
        }
        return goal;
    });
}

export async function listGoals(req, res) {
    const goals = await Goal.find({ userId: req.userId }).sort({ createdAt: -1, _id: -1 }).lean();
    res.json({ goals: goals.map(toResponse) });
}

export async function getGoal(req, res) {
    const filter = goalFilter(req);
    if (!filter) return sendNotFound(res);
    const goal = await Goal.findOne(filter).lean();
    if (!goal) return sendNotFound(res);
    res.json({ goal: toResponse(goal) });
}

export async function createGoal(req, res) {
    const { fields, message } = readGoalInput(req.body, true);
    if (message) return res.status(400).json({ message });
    const goal = await mongoose.connection.transaction(async (session) => {
        if (!await lockUserWrites(req.userId, req.sessionVersion, session)) return null;
        const [created] = await Goal.create([{ ...fields, userId: req.userId }], { session });
        return created;
    });
    if (!goal) return res.status(401).json({ message: 'Authentication required' });
    res.status(201).json({ goal: toResponse(goal) });
}

export async function updateGoal(req, res) {
    const filter = goalFilter(req);
    if (!filter) return sendNotFound(res);
    const { fields, message } = readGoalInput(req.body);
    if (message) return res.status(400).json({ message });

    // A goal title may begin with a dollar sign. Store it as text in the update pipeline.
    const values = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, { $literal: value }]));
    const goal = await updateAndNotify(filter, { $set: values });
    if (!goal) return sendNotFound(res);
    res.json({ goal: toResponse(goal) });
}

export async function addGoalFunds(req, res) {
    const filter = goalFilter(req);
    if (!filter) return sendNotFound(res);
    const { amount } = req.body ?? {};
    if (!isPositivePaise(amount) || Object.keys(req.body).length !== 1) {
        return res.status(400).json({ message: 'Provide only amount, a positive integer in paise' });
    }

    const goal = await updateAndNotify(
        { ...filter, currentAmount: { $lte: Number.MAX_SAFE_INTEGER - amount } },
        { $set: { currentAmount: { $add: ['$currentAmount', amount] } } },
    );
    if (goal) return res.json({ goal: toResponse(goal) });
    if (!await Goal.exists(filter)) return sendNotFound(res);
    res.status(409).json({ message: 'Adding this amount would exceed the maximum goal balance' });
}

export async function deleteGoal(req, res) {
    const filter = goalFilter(req);
    if (!filter) return sendNotFound(res);
    const { deletedCount } = await Goal.deleteOne(filter);
    if (!deletedCount) return sendNotFound(res);
    res.sendStatus(204);
}
