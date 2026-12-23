import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import MonthlySpendingSummary from '../models/MonthlySpendingSummary.js';
import MonthlySummaryJob from '../models/MonthlySummaryJob.js';
import Notification from '../models/Notification.js';
import RecurringReminderJob from '../models/RecurringReminderJob.js';
import RecurringTransaction from '../models/RecurringTransaction.js';
import Transaction from '../models/Transaction.js';
import { addMonths, currentAnalyticsMonth, monthKey } from '../utils/analyticsDates.js';
import { DAY_MS, utcDay } from '../utils/recurringExpenses.js';
import { clientOrigin, password, registerAgent, useTestDatabase } from './fixtures.js';

describe('external scheduler', () => {
    const db = useTestDatabase();
    const endpoint = '/api/internal/jobs/run';
    const current = currentAnalyticsMonth(new Date(), 'UTC');
    const closedMonth = addMonths(current, -1);
    const month = monthKey(closedMonth);
    const secret = randomBytes(32).toString('hex');
    let cloudflare;
    let fetchSpy;

    const trigger = (app = db.app) => request(app).post(endpoint).set('Authorization', 'Bearer ' + secret);
    const consent = (agent, enabled = true) => agent.put('/api/users/me').send({
        timezone: 'UTC', aiConsent: true, monthlySummaryConsent: enabled,
    }).expect(200);

    beforeEach(() => {
        vi.stubEnv('FINTRACK_JOBS_SECRET', secret);
        vi.stubEnv('CLOUDFLARE_ACCOUNT_ID', 'a'.repeat(32));
        vi.stubEnv('CLOUDFLARE_API_TOKEN', 'test-monthly-token');
        const existingFetch = globalThis.fetch;
        cloudflare = vi.fn(async () => Response.json({ choices: [{ message: { content: 'Recorded income was higher than spending.' } }] }));
        fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url, options) =>
            String(url).startsWith('https://api.cloudflare.com/') ? cloudflare(url, options) : existingFetch(url, options));
    });

    afterEach(() => fetchSpy.mockRestore());

    it('requires a separate scheduler secret and retains HTTPS and browser protections', async () => {
        const { agent } = await registerAgent(db.app, 'SchedulerSession');
        await agent.post(endpoint).expect(401);
        await request(db.app).post(endpoint).set('Authorization', 'Bearer ' + 'f'.repeat(64)).expect(401);
        await trigger().query({ userId: 'supplied' }).expect(400);
        await trigger(createApp(clientOrigin, { production: true, trustedProxies: ['loopback'] })).expect(403);
        await trigger(createApp(clientOrigin, { production: true, trustedProxies: ['loopback'] }))
            .set('X-Forwarded-Proto', 'https').expect(200);
        await request(db.app).post('/api/ai/monthly-summary').set('Authorization', 'Bearer ' + secret).expect(403);
        vi.stubEnv('FINTRACK_JOBS_SECRET', '');
        await trigger().expect(503);
    });

    it('saves and explains one closed-month summary for the consenting owner across simultaneous calls', async () => {
        const { agent, user } = await registerAgent(db.app, 'MonthlyConsent');
        const { agent: other, user: otherUser } = await registerAgent(db.app, 'MonthlyManualOnly');
        await consent(agent);
        await consent(other, false);
        const item = (userId, type, amount, date) => ({
            userId, type, amount, date, title: 'Private ledger title', description: 'Private memo',
            categoryId: type === 'income' ? db.categories.salary : db.categories.food,
        });
        await Transaction.create([
            item(user.id, 'income', 100_000, closedMonth),
            item(user.id, 'expense', 25_000, closedMonth),
            item(user.id, 'expense', 900_000, current),
            item(otherUser.id, 'expense', 800_000, closedMonth),
        ]);
        await Promise.all([trigger().expect(200), trigger().expect(200)]);
        await trigger().expect(200);
        expect(cloudflare).toHaveBeenCalledTimes(1);
        const payload = JSON.parse(cloudflare.mock.calls[0][1].body);
        expect(JSON.parse(payload.messages[1].content)).toEqual({ month, incomePaise: 100_000, expensePaise: 25_000 });
        const { body } = await agent.get('/api/ai/monthly-summaries').expect(200);
        expect(body.summaries).toEqual([{
            month, incomePaise: 100_000, expensePaise: 25_000, netPaise: 75_000,
            hasTransactions: true, summary: 'Recorded income was higher than spending.',
        }]);
        await other.get('/api/ai/monthly-summaries').query({ userId: user.id }).expect(200, { summaries: [] });
        expect(await MonthlySpendingSummary.countDocuments({ userId: user.id })).toBe(1);
        expect(await MonthlySummaryJob.exists({ _id: otherUser.id })).toBeNull();
    });

    it('handles empty months, turning off consent, and account removal', async () => {
        const { agent, user } = await registerAgent(db.app, 'MonthlyEmpty');
        const { agent: revoked, user: revokedUser } = await registerAgent(db.app, 'MonthlyRevoked');
        await consent(agent);
        await consent(revoked);
        await revoked.put('/api/users/me').send({ aiConsent: false }).expect(200);
        expect(await MonthlySummaryJob.exists({ _id: revokedUser.id })).toBeNull();

        await trigger().expect(200);
        expect(cloudflare).not.toHaveBeenCalled();
        expect((await agent.get('/api/ai/monthly-summaries').expect(200)).body.summaries[0]).toMatchObject({
            hasTransactions: false, summary: 'There were no recorded transactions this month.',
        });
        await revoked.get('/api/ai/monthly-summaries').expect(200, { summaries: [] });
        await agent.put('/api/users/me').send({ monthlySummaryConsent: false }).expect(200);
        expect(await MonthlySummaryJob.exists({ _id: user.id })).toBeNull();
        const { body: archive } = await agent.get('/api/users/me/export').expect(200);
        expect(archive.monthlySpendingSummaries).toHaveLength(1);
        await agent.delete('/api/users/me').send({ currentPassword: password }).expect(204);
        expect(await MonthlySpendingSummary.exists({ userId: user.id })).toBeNull();
    });

    it('retains one calculated summary on provider failure and also processes recurring reminders', async () => {
        const { agent, user } = await registerAgent(db.app, 'MonthlyFallback');
        await consent(agent);
        await Transaction.create({ userId: user.id, categoryId: db.categories.food,
            type: 'expense', amount: 10_300, title: 'Meal', date: closedMonth });
        const today = utcDay(new Date());
        const schedule = await RecurringTransaction.create({
            userId: user.id, categoryId: db.categories.food, patternKey: 'fixture', title: 'Meal',
            amount: 10_300, frequency: 'weekly', anchorDay: 1, nextDueDate: new Date(today + DAY_MS),
        });
        await RecurringReminderJob.create({ _id: schedule._id, userId: user.id, runAt: new Date(today) });
        cloudflare.mockRejectedValueOnce(Error('Test provider unavailable'));

        await trigger().expect(200);
        await trigger().expect(200);
        const { body } = await agent.get('/api/ai/monthly-summaries').expect(200);
        expect(body.summaries).toHaveLength(1);
        expect(body.summaries[0].summary).toBe('Recorded spending exceeded recorded income this month.');
        expect(cloudflare).toHaveBeenCalledTimes(1);
        expect(await Notification.countDocuments({ userId: user.id, type: 'recurring_reminder' })).toBe(1);
        expect(await Transaction.countDocuments({ userId: user.id })).toBe(1);
    });
});
