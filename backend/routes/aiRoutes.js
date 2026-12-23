import { Router } from 'express';
import { Types } from 'mongoose';
import { chat, deleteConversation, getConversation, listConversations } from '../controllers/aiChatController.js';
import { predictions } from '../controllers/predictionsController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import Transaction from '../models/Transaction.js';
import User from '../models/User.js';
import { AiServiceError, cloudflareConfig, generateSpendingSummary } from '../services/aiService.js';
import { addMonths, currentAnalyticsMonth, monthKey } from '../utils/analyticsDates.js';
import { aiConsentError, aiConsentFilter, reserveAiAttempt } from '../utils/aiQuota.js';
import { userLimit } from '../utils/rateLimits.js';

const router = Router();

async function monthlySummary(req, res) {
    if (Object.keys(req.body ?? {}).length || Object.keys(req.query).length) {
        return res.status(400).json({ message: 'Monthly summaries do not accept request parameters.' });
    }
    const eligible = aiConsentFilter(req);
    const user = await User.findOne(eligible).select('timezone').lean();
    if (!user) throw aiConsentError();

    const config = cloudflareConfig();
    if (!config) return res.status(503).json({ message: 'AI summaries are not configured.' });

    const start = currentAnalyticsMonth(new Date(), user.timezone);
    const month = monthKey(start);
    const totals = await Transaction.aggregate([
        { $match: { userId: new Types.ObjectId(req.userId), date: { $gte: start, $lt: addMonths(start, 1) } } },
        { $group: { _id: '$type', amount: { $sum: '$amount' } } },
    ]);
    if (!totals.length) return res.json({ month, summary: null });

    await reserveAiAttempt(eligible);
    const summary = await generateSpendingSummary(config, {
        month,
        incomePaise: totals.find((row) => row._id === 'income')?.amount ?? 0,
        expensePaise: totals.find((row) => row._id === 'expense')?.amount ?? 0,
    });
    res.json({ month, summary });
}

router.use(requireAuth);
router.get('/predictions', userLimit('spending-predictions', 60), predictions);
router.post('/monthly-summary', userLimit('ai-monthly-summary', 20), monthlySummary);
router.post('/chat', userLimit('ai-chat', 20), chat);
router.get('/conversations', listConversations);
router.get('/conversations/:id', getConversation);
router.delete('/conversations/:id', deleteConversation);

router.use((error, _req, res, next) => {
    if (!(error instanceof AiServiceError)) return next(error);
    if (error.retryAfter) res.set('Retry-After', String(error.retryAfter));
    res.status(error.status).json({ message: error.message });
});

export default router;
