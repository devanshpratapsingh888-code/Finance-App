import mongoose from 'mongoose';

const schema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    month: { type: String, required: true },
    expiresAt: { type: Date, required: true },
}, { timestamps: { updatedAt: false } });

schema.index({ userId: 1, month: 1, categoryId: 1 }, { unique: true });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('BudgetSuggestionDismissal', schema);
