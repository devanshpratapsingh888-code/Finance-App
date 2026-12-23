import mongoose from 'mongoose';
import Budget from '../models/Budget.js';
import Category from '../models/Category.js';
import Transaction from '../models/Transaction.js';
import { overlapFilter } from '../utils/budgetRules.js';
import { lockUserWrites } from '../utils/userAccount.js';

const CATEGORY_FIELDS = ['name', 'type', 'icon', 'color'];
const NOT_FOUND = { status: 404, body: { message: 'Category not found' } };
const DUPLICATE = { message: 'A category with that name and type already exists' };

function visibleTo(userId) {
    return { $or: [{ userId }, { userId: null, isDefault: true }] };
}

function publicCategory({ _id, userId, name, type, icon, color, isDefault }) {
    return { id: _id.toString(), userId, name, type, icon, color, isDefault };
}

function readCategory(body, creating) {
    const fields = {};
    for (const key of CATEGORY_FIELDS) {
        if (!body || !Object.hasOwn(body, key)) continue;
        if (typeof body[key] !== 'string' || !body[key].trim()) {
            return { message: `${key} must be a non-empty string` };
        }
        fields[key] = body[key].trim();
    }

    if (creating && !fields.name) return { message: 'name is required' };
    if ((creating || fields.type) && !['income', 'expense'].includes(fields.type)) {
        return { message: 'type must be income or expense' };
    }
    if (!Object.keys(fields).length) return { message: 'Provide a category field to update' };
    return { fields };
}

async function countReferences(filter, session) {
    const transactions = await Transaction.countDocuments(filter).session(session);
    const budgets = await Budget.countDocuments(filter).session(session);
    return { transactions, budgets };
}

export async function listCategories(req, res) {
    const categories = await Category.find(visibleTo(req.userId)).sort({ type: 1, name: 1, _id: 1 });
    res.json({ categories: categories.map(publicCategory) });
}

export async function createCategory(req, res) {
    const input = readCategory(req.body, true);
    if (input.message) return res.status(400).json({ message: input.message });

    try {
        const category = await mongoose.connection.transaction(async (session) => {
            if (!await lockUserWrites(req.userId, req.sessionVersion, session)) return null;
            const [created] = await Category.create([{ ...input.fields, userId: req.userId }], { session });
            return created;
        });
        if (!category) return res.status(401).json({ message: 'Authentication required' });
        res.status(201).json({ category: publicCategory(category) });
    } catch (error) {
        if (error.code !== 11000) throw error;
        res.status(409).json(DUPLICATE);
    }
}

export async function updateCategory(req, res) {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) {
        return res.status(400).json({ message: 'Invalid category ID' });
    }
    const input = readCategory(req.body, false);
    if (input.message) return res.status(400).json({ message: input.message });

    const userId = new mongoose.Types.ObjectId(req.userId);
    const owned = { _id: req.params.id, userId, isDefault: false };
    try {
        const result = await mongoose.connection.transaction(async (session) => {
            const category = await Category.findOne(owned).session(session);
            if (!category) return NOT_FOUND;

            if (input.fields.type && input.fields.type !== category.type) {
                const counts = await countReferences({ userId, categoryId: category._id }, session);
                if (counts.transactions || counts.budgets) {
                    return { status: 409, body: { message: 'Cannot change the type of a category in use', counts } };
                }
            }

            const updated = await Category.findOneAndUpdate(owned, { $set: input.fields }, {
                session, runValidators: true, returnDocument: 'after',
            });
            return { status: 200, body: { category: publicCategory(updated) } };
        });
        res.status(result.status).json(result.body);
    } catch (error) {
        if (error.code !== 11000) throw error;
        res.status(409).json(DUPLICATE);
    }
}

export async function deleteCategory(req, res) {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) {
        return res.status(400).json({ message: 'Invalid category ID' });
    }
    const moveToCategoryId = req.body?.moveToCategoryId;
    if (moveToCategoryId !== undefined && !mongoose.isObjectIdOrHexString(moveToCategoryId)) {
        return res.status(400).json({ message: 'Invalid destination category ID' });
    }

    const userId = new mongoose.Types.ObjectId(req.userId);
    const owned = { _id: req.params.id, userId, isDefault: false };
    try {
        const result = await mongoose.connection.transaction(async (session) => {
            if (moveToCategoryId && !await lockUserWrites(userId, req.sessionVersion, session)) {
                return { status: 401, body: { message: 'Authentication required' } };
            }
            const category = await Category.findOne(owned).session(session);
            if (!category) return NOT_FOUND;

            const references = { userId, categoryId: category._id };
            const counts = await countReferences(references, session);
            if (!moveToCategoryId && (counts.transactions || counts.budgets)) {
                return { status: 409, body: { message: 'Category is in use', counts } };
            }

            if (moveToCategoryId) {
                const destination = await Category.findOne({ _id: moveToCategoryId, ...visibleTo(userId) }).session(session);
                if (!destination) return { status: 404, body: { message: 'Destination category not found' } };
                if (category._id.equals(destination._id) || category.type !== destination.type) {
                    return { status: 400, body: { message: 'Choose a different category of the same type' } };
                }

                if (counts.budgets) {
                    const schedules = await Budget.find(references).select('startDate endDate').session(session).lean();
                    const conflict = await Budget.exists({ userId, categoryId: destination._id,
                        $or: schedules.map(overlapFilter) }).session(session);
                    if (conflict) {
                        return { status: 409, body: { message: 'Moving these budgets would overlap a destination budget', counts } };
                    }
                }

                if (!destination.isDefault) {
                    // Coordinate with concurrent deletes and type changes of the destination.
                    await Category.updateOne({ _id: destination._id, userId }, { $inc: { __v: 1 } }, { session });
                }
                const change = { $set: { categoryId: destination._id } };
                await Transaction.updateMany({ ...references, 'unusualSpending.active': true }, {
                    $set: { 'unusualSpending.active': false },
                }, { session });
                await Transaction.updateMany(references, change, { session });
                await Budget.updateMany(references, { $set: { categoryId: destination._id, alertsSent: [], alertPeriodStart: null } }, { session });
            }

            await Category.deleteOne(owned, { session });
            return { status: 200, body: { deleted: true, moved: counts } };
        });
        res.status(result.status).json(result.body);
    } catch (error) {
        if (error.code !== 11000) throw error;
        res.status(409).json({ message: 'Moving records would create a conflict with the destination category' });
    }
}
