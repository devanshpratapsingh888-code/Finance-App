import { Router } from 'express';
import { Types } from 'mongoose';
import { requireAuth } from '../middleware/authMiddleware.js';
import Transaction from '../models/Transaction.js';
import User from '../models/User.js';
import { AiServiceError, cloudflareConfig, generateSpendingSummary } from '../services/aiService.js';
import { addMonths, currentAnalyticsMonth, monthKey } from '../utils/analyticsDates.js';
import { userLimit } from '../utils/rateLimits.js';
import { sessionVersionFilter } from '../utils/userAccount.js';

const router = Router();
const DAILY_LIMIT = 5;
const CONSENT_MESSAGE = 'Enable AI spending summaries in Settings first.';
const unavailableMessage = 'AI summaries are not configured.';

async function monthlySummary(req, res) {
    if (Object.keys(req.body ?? {}).length || Object.keys(req.query).length) {
        return res.status(400).json({ message: 'Monthly summaries do not accept request parameters.' });
    }
    const eligible = { _id: req.userId, ...sessionVersionFilter(req.sessionVersion), aiConsent: true };
    const user = await User.findOne(eligible).select('timezone').lean();
    if (!user) return res.status(403).json({ message: CONSENT_MESSAGE });

    const config = cloudflareConfig();
    if (!config) return res.status(503).json({ message: unavailableMessage });

    const start = currentAnalyticsMonth(new Date(), user.timezone);
    const month = monthKey(start);
    const totals = await Transaction.aggregate([
        { $match: { userId: new Types.ObjectId(req.userId), date: { $gte: start, $lt: addMonths(start, 1) } } },
        { $group: { _id: '$type', amount: { $sum: '$amount' } } },
    ]);
    if (!totals.length) return res.json({ month, summary: null });

    const now = new Date();
    const day = now.toISOString().slice(0, 10);
    const sameDay = { $eq: ['$aiUsageDay', day] };
    const reserved = await User.updateOne({
        ...eligible,
        // Session version matching can also include an $or.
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
    if (!reserved.matchedCount) {
        if (!await User.exists(eligible)) return res.status(403).json({ message: CONSENT_MESSAGE });
        const midnight = new Date(now);
        midnight.setUTCHours(24, 0, 0, 0);
        return res.set('Retry-After', String(Math.ceil((midnight - now) / 1000)))
            .status(429).json({ message: 'Daily AI limit reached. Try again after midnight UTC.' });
    }

    try {
        const summary = await generateSpendingSummary(config, {
            month,
            incomePaise: totals.find((row) => row._id === 'income')?.amount ?? 0,
            expensePaise: totals.find((row) => row._id === 'expense')?.amount ?? 0,
        });
        res.json({ month, summary });
    } catch (error) {
        if (!(error instanceof AiServiceError)) throw error;
        res.status(error.status).json({ message: error.message });
    }
}

router.post('/monthly-summary', requireAuth, userLimit('ai-monthly-summary', 20), monthlySummary);

export default router;
