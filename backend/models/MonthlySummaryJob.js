import mongoose from 'mongoose';

// Scheduler metadata only. The _id is the owner and is used to scope all account data reads.
const schema = new mongoose.Schema({
    _id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    month: { type: String, required: true },
    runAt: { type: Date, required: true },
}, { versionKey: false });

schema.index({ runAt: 1, _id: 1 });

export default mongoose.model('MonthlySummaryJob', schema);
