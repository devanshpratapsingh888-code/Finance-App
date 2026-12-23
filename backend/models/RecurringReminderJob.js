import mongoose from 'mongoose';

// Scheduler metadata only. All schedule and notification access is scoped to the job's owner.
const schema = new mongoose.Schema({
    _id: { type: mongoose.Schema.Types.ObjectId, ref: 'RecurringTransaction', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    runAt: { type: Date, required: true },
}, { versionKey: false });

schema.index({ runAt: 1, _id: 1 });
schema.index({ userId: 1 });

export default mongoose.model('RecurringReminderJob', schema);
