import mongoose from 'mongoose';

const transactionSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    title: { type: String, required: true, trim: true, maxlength: 100 },
    amount: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    type: { type: String, required: true, enum: ['income', 'expense'] },
    date: { type: Date, required: true },
    description: { type: String, trim: true, default: '' },
    paymentMethod: { type: String, trim: true, default: '' },
}, { timestamps: true });

transactionSchema.index({ userId: 1, date: -1 });

export default mongoose.model('Transaction', transactionSchema);
