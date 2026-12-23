import mongoose from 'mongoose';

const unusualSpendingSchema = new mongoose.Schema({
    active: { type: Boolean, required: true },
    medianPaise: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    earlierExpenseCount: { type: Number, required: true, min: 5, validate: Number.isSafeInteger },
    dismissedAt: { type: Date, default: null },
    feedback: { type: String, enum: ['useful', 'not_useful'], default: null },
}, { _id: false });

const transactionSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    title: { type: String, required: true, trim: true, maxlength: 100 },
    amount: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    type: { type: String, required: true, enum: ['income', 'expense'] },
    date: { type: Date, required: true },
    description: { type: String, trim: true, default: '' },
    paymentMethod: { type: String, trim: true, default: '' },
    unusualSpending: unusualSpendingSchema,
}, { timestamps: true });

transactionSchema.index({ userId: 1, date: -1 });
transactionSchema.index({ userId: 1, type: 1, categoryId: 1, date: 1 });
transactionSchema.index({ userId: 1, type: 1, categoryId: 1, date: 1, createdAt: 1, _id: 1 });

export default mongoose.model('Transaction', transactionSchema);
