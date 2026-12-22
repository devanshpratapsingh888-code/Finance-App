import mongoose from 'mongoose';

const categorySchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    name: { type: String, required: true, trim: true },
    type: { type: String, required: true, enum: ['income', 'expense'] },
    icon: { type: String, default: 'tag', trim: true },
    color: { type: String, default: '#64748b', trim: true },
    isDefault: { type: Boolean, default: false },
});

categorySchema.index({ userId: 1, type: 1, name: 1 }, { unique: true });

export default mongoose.model('Category', categorySchema);
