import mongoose from 'mongoose';
import { BUDGET_PERIODS } from '../utils/budgetRules.js';

const budgetSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    amount: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    period: { type: String, required: true, enum: BUDGET_PERIODS },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    alertsSent: { type: [{ type: Number, enum: [80, 90, 100] }], default: [] },
    alertPeriodStart: { type: Date, default: null, select: false },
}, { timestamps: true });

budgetSchema.index({ userId: 1, categoryId: 1, startDate: 1, endDate: 1 });

export default mongoose.model('Budget', budgetSchema);
