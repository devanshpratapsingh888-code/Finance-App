import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    type: { type: String, enum: ['budget_threshold', 'goal_completed', 'unusual_spending', 'recurring_reminder'], required: true },
    isRead: { type: Boolean, default: false, required: true },
    deletedAt: { type: Date, default: null },
    budgetId: { type: mongoose.Schema.Types.ObjectId, ref: 'Budget' },
    budgetPeriod: String,
    calendarStart: Date,
    threshold: Number,
    transactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction' },
    recurringTransactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'RecurringTransaction' },
    recurringDueDate: Date,
}, { timestamps: { updatedAt: false } });

notificationSchema.index({ userId: 1, deletedAt: 1, createdAt: -1, _id: -1 });
notificationSchema.index({ userId: 1, deletedAt: 1, isRead: 1 });
notificationSchema.index(
    { userId: 1, budgetId: 1, budgetPeriod: 1, calendarStart: 1, threshold: 1 },
    { unique: true, partialFilterExpression: { type: 'budget_threshold' } },
);
notificationSchema.index({ userId: 1, transactionId: 1 }, {
    unique: true, partialFilterExpression: { type: 'unusual_spending' },
});
notificationSchema.index({ userId: 1, recurringTransactionId: 1, recurringDueDate: 1 }, {
    unique: true, partialFilterExpression: { type: 'recurring_reminder' },
});

export default mongoose.model('Notification', notificationSchema);
