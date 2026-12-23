import mongoose from 'mongoose';
import AIConversation, { MAX_CHAT_QUESTION, MAX_CHAT_TURNS, MAX_CONVERSATIONS } from '../models/AIConversation.js';
import User from '../models/User.js';
import { AiServiceError, cloudflareConfig, generateChatExplanation } from '../services/aiService.js';
import { currentAnalyticsMonth } from '../utils/analyticsDates.js';
import { getAiChatFacts } from '../utils/aiChatFacts.js';
import { aiConsentError, aiConsentFilter, reserveAiAttempt } from '../utils/aiQuota.js';
import { lockUserWrites } from '../utils/userAccount.js';

const historyFields = 'title createdAt updatedAt';
const detailFields = historyFields + ' turns';
const notFound = () => new AiServiceError(404, 'Conversation not found.');
const fullConversation = () => new AiServiceError(409, 'This chat has reached its message limit. Start a new chat.');

function owned(req, id) {
    if (!mongoose.isObjectIdOrHexString(id)) throw notFound();
    return { _id: id, userId: req.userId };
}

export async function listConversations(req, res) {
    const items = await AIConversation.find({ userId: req.userId }).select(historyFields)
        .sort({ updatedAt: -1, _id: -1 }).limit(MAX_CONVERSATIONS).lean();
    res.json({ items });
}

export async function getConversation(req, res) {
    const conversation = await AIConversation.findOne(owned(req, req.params.id)).select(detailFields).lean();
    if (!conversation) throw notFound();
    res.json({ conversation });
}

export async function deleteConversation(req, res) {
    const result = await AIConversation.deleteOne(owned(req, req.params.id));
    if (!result.deletedCount) throw notFound();
    res.sendStatus(204);
}

async function saveTurn(req, eligible, filter, turn) {
    return mongoose.connection.transaction(async (session) => {
        if (!await lockUserWrites(req.userId, req.sessionVersion, session) ||
            !await User.exists(eligible).session(session)) throw aiConsentError();

        if (filter) {
            const conversation = await AIConversation.findOneAndUpdate(
                { ...filter, [`turns.${MAX_CHAT_TURNS - 1}`]: { $exists: false } },
                { $push: { turns: turn } },
                { session, returnDocument: 'after', runValidators: true },
            ).select(detailFields).lean();
            if (conversation) return conversation;
            if (!await AIConversation.exists(filter).session(session)) throw notFound();
            throw fullConversation();
        }

        const count = await AIConversation.countDocuments({ userId: req.userId }).session(session);
        if (count >= MAX_CONVERSATIONS) throw new AiServiceError(409, 'Delete an older chat before starting a new one.');
        const [conversation] = await AIConversation.create([{
            userId: req.userId, title: turn.question.slice(0, 80), turns: [turn],
        }], { session });
        const { _id, title, turns, createdAt, updatedAt } = conversation.toObject();
        return { _id, title, turns, createdAt, updatedAt };
    });
}

export async function chat(req, res) {
    const { question, conversationId } = req.body ?? {};
    if (Object.keys(req.body ?? {}).some((key) => !['question', 'conversationId'].includes(key)) ||
        typeof question !== 'string' || !question.trim() || question.trim().length > MAX_CHAT_QUESTION) {
        throw new AiServiceError(400, 'Enter a question of 1 to 500 characters.');
    }

    const eligible = aiConsentFilter(req);
    const user = await User.findOne(eligible).select('timezone').lean();
    if (!user) throw aiConsentError();
    const filter = conversationId === undefined ? null : owned(req, conversationId);
    if (filter) {
        const existing = await AIConversation.findOne(filter).select('turns._id').lean();
        if (!existing) throw notFound();
        if (existing.turns.length >= MAX_CHAT_TURNS) throw fullConversation();
    } else if (await AIConversation.countDocuments({ userId: req.userId }) >= MAX_CONVERSATIONS) {
        throw new AiServiceError(409, 'Delete an older chat before starting a new one.');
    }

    const now = new Date();
    const facts = await getAiChatFacts(
        new mongoose.Types.ObjectId(req.userId), currentAnalyticsMonth(now, user.timezone), question.trim(),
    );
    let answer = facts.answer;
    if (!answer) {
        answer = 'The AI explanation is unavailable. Your calculated figures are shown below.';
        const config = cloudflareConfig();
        if (config) {
            await reserveAiAttempt(eligible);
            try {
                answer = await generateChatExplanation(config, facts.summary);
            } catch (error) {
                if (!(error instanceof AiServiceError)) throw error;
            }
        }
    }

    const conversation = await saveTurn(req, eligible, filter, {
        question: question.trim(), answer, figures: facts.figures ?? [], askedAt: now,
    });
    res.status(filter ? 200 : 201).json({ conversation });
}
