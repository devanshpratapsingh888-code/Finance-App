import mongoose from 'mongoose';

export const RECURRING_FREQUENCIES = ['weekly', 'monthly', 'yearly'];

const schema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    patternKey: { type: String, required: true },
    title: { type: String, required: true, maxlength: 100 },
    amount: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    frequency: { type: String, enum: RECURRING_FREQUENCIES, required: true },
    anchorDay: { type: Number, required: true, min: 1, max: 31 },
    monthEnd: { type: Boolean, default: false },
    nextDueDate: { type: Date, required: true },
    active: { type: Boolean, default: true, required: true },
}, { timestamps: true });

schema.index({ userId: 1, patternKey: 1 }, { unique: true });
schema.index({ userId: 1, active: 1, nextDueDate: 1 });

export default mongoose.model('RecurringTransaction', schema);
