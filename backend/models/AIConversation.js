import mongoose from 'mongoose';

export const MAX_CHAT_QUESTION = 500;
export const MAX_CHAT_TURNS = 30;
export const MAX_CONVERSATIONS = 30;

const figureSchema = new mongoose.Schema({
    label: { type: String, required: true },
    paise: { type: Number, required: true, validate: Number.isSafeInteger },
    month: String,
}, { _id: false });

const turnSchema = new mongoose.Schema({
    question: { type: String, required: true, maxlength: MAX_CHAT_QUESTION },
    answer: { type: String, required: true, maxlength: 1_000 },
    figures: { type: [figureSchema], default: [] },
    askedAt: { type: Date, required: true },
});

const conversationSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, maxlength: 80 },
    turns: { type: [turnSchema], required: true },
}, { timestamps: true });

conversationSchema.index({ userId: 1, updatedAt: -1, _id: -1 });

export default mongoose.model('AIConversation', conversationSchema);
