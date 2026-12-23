import mongoose from 'mongoose';

// A durable queue of opaque object keys. It contains no receipt contents or account identifiers.
const schema = new mongoose.Schema({
    _id: { type: String, required: true },
    deleteAfter: { type: Date, required: true },
}, { versionKey: false });
schema.index({ deleteAfter: 1 });

export default mongoose.model('ReceiptCleanup', schema);
