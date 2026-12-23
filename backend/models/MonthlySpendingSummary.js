import mongoose from 'mongoose';

const paise = { type: Number, required: true, min: 0, validate: Number.isSafeInteger };

const schema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    month: { type: String, required: true },
    incomePaise: paise,
    expensePaise: paise,
    netPaise: { type: Number, required: true, validate: Number.isSafeInteger },
    hasTransactions: { type: Boolean, required: true },
    summary: { type: String, required: true, maxlength: 1000 },
}, { timestamps: true });

schema.index({ userId: 1, month: -1 }, { unique: true });

export default mongoose.model('MonthlySpendingSummary', schema);
