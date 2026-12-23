import mongoose from 'mongoose';

const schema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    transactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction', default: null },
    fileHash: { type: String, required: true },
    draftImage: { type: Buffer, select: false },
    expiresAt: Date,
}, { timestamps: true });

schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
schema.index({ userId: 1, fileHash: 1 });
schema.index({ userId: 1, transactionId: 1 });

export default mongoose.model('Receipt', schema);
