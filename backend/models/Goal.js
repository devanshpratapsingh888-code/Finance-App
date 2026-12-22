import mongoose from 'mongoose';

export const GOAL_COLORS = ['green', 'blue', 'yellow', 'purple', 'red'];
export const GOAL_TITLE_LIMIT = 100;

const goalSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true, maxlength: GOAL_TITLE_LIMIT },
    targetAmount: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
    currentAmount: { type: Number, default: 0, required: true, min: 0, validate: Number.isSafeInteger },
    deadline: { type: Date, default: null },
    status: { type: String, enum: ['active', 'completed'], required: true, default: 'active' },
    color: { type: String, enum: GOAL_COLORS, required: true, default: 'green' },
}, { timestamps: true });

goalSchema.index({ userId: 1, createdAt: -1, _id: -1 });

export default mongoose.model('Goal', goalSchema);
