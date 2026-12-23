import User from '../models/User.js';
import { AiServiceError } from '../services/aiService.js';
import { sessionVersionFilter } from './userAccount.js';

const DAILY_LIMIT = 5;
const consentMessage = 'Enable AI spending summaries in Settings first.';

export function aiConsentFilter(req) {
    return { _id: req.userId, ...sessionVersionFilter(req.sessionVersion), aiConsent: true };
}

export function aiConsentError() {
    return new AiServiceError(403, consentMessage);
}

export async function reserveAiAttempt(eligible) {
    const now = new Date();
    const day = now.toISOString().slice(0, 10);
    const sameDay = { $eq: ['$aiUsageDay', day] };
    const reserved = await User.updateOne({
        ...eligible,
        $and: [{ $or: [
            { aiUsageDay: { $exists: false } },
            { aiUsageDay: { $lt: day } },
            { aiUsageDay: day, aiUsageCount: { $lt: DAILY_LIMIT } },
        ] }],
    }, [{
        $set: {
            aiUsageDay: day,
            aiUsageCount: { $cond: [sameDay, { $add: ['$aiUsageCount', 1] }, 1] },
        },
    }], { timestamps: false, updatePipeline: true });
    if (reserved.matchedCount) return;
    if (!await User.exists(eligible)) throw aiConsentError();

    const midnight = new Date(now);
    midnight.setUTCHours(24, 0, 0, 0);
    const error = new AiServiceError(429, 'Daily AI limit reached. Try again after midnight UTC.');
    error.retryAfter = Math.ceil((midnight - now) / 1000);
    throw error;
}
