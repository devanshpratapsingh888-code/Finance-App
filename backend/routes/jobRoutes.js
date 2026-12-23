import { timingSafeEqual } from 'node:crypto';
import { processMonthlySummaries } from '../utils/monthlySummaries.js';
import { processRecurringReminders } from '../utils/recurringReminders.js';

export async function runScheduledJobs(req, res) {
    const secret = process.env.FINTRACK_JOBS_SECRET;
    if (!/^[a-f\d]{64}$/i.test(secret ?? '')) return res.status(503).json({ message: 'Scheduler is not configured' });
    const token = req.get('Authorization')?.match(/^Bearer ([a-f\d]{64})$/i)?.[1];
    if (!token || !timingSafeEqual(Buffer.from(secret), Buffer.from(token))) {
        return res.status(401).json({ message: 'Scheduler authentication required' });
    }
    if (Object.keys(req.query).length) return res.status(400).json({ message: 'This job does not accept query parameters' });

    const now = new Date();
    const [reminders, monthly] = await Promise.allSettled([
        processRecurringReminders(now),
        processMonthlySummaries(now),
    ]);
    const failed = reminders.status === 'rejected' || monthly.status === 'rejected' ||
        reminders.value?.failed > 0 || monthly.value?.failed > 0;
    if (failed) return res.status(503).json({ message: 'Some scheduled work will be retried' });
    res.json({ ok: true, reminders: reminders.value, summaries: monthly.value });
}
