import { describe, expect, it } from 'vitest';
import Notification from '../models/Notification.js';
import RecurringReminderJob from '../models/RecurringReminderJob.js';
import RecurringTransaction from '../models/RecurringTransaction.js';
import Transaction from '../models/Transaction.js';
import { DAY_MS, detectRecurringExpenses, utcDay } from '../utils/recurringExpenses.js';
import { processRecurringReminders } from '../utils/recurringReminders.js';
import { client, password, registerAgent, useTestDatabase } from './fixtures.js';

const fixedNow = new Date('2026-04-01T00:00:00Z');
const records = (dates, options = {}) => dates.map((value, index) => ({
    date: new Date(value + 'T00:00:00Z'), categoryId: 'shared-category', title: 'Example expense',
    amount: [10_000, 10_300, 10_900][index] ?? 10_000, ...options,
}));

describe('recurring expense detection', () => {
    it('finds weekly, month-end monthly and yearly patterns', () => {
        const weekly = records(['2026-03-12', '2026-03-19', '2026-03-26'], { title: 'Class' });
        const monthly = records(['2026-01-31', '2026-02-28', '2026-03-31'], { title: 'Internet' });
        const yearly = records(['2023-12-15', '2024-12-15', '2025-12-15'], { title: 'Annual license' });
        const suggestions = detectRecurringExpenses([...weekly, ...monthly, ...yearly], fixedNow);
        expect(suggestions.map(({ frequency, nextDueDate, amount }) => [frequency, nextDueDate.toISOString().slice(0, 10), amount]))
            .toEqual([['weekly', '2026-04-02', 10_300], ['monthly', '2026-04-30', 10_300], ['yearly', '2026-12-15', 10_300]]);
    });

    it('normalizes titles, ignores unrelated amounts, and requires three comparable entries', () => {
        const matching = records(['2026-01-28', '2026-02-28', '2026-03-28']).map((record, index) => ({
            ...record, title: ['Fiber bill January 318', 'FÍBER PAYMENT February', 'Fiber - March renewal'][index],
        }));
        const [suggestion] = detectRecurringExpenses([
            ...matching, ...records(['2026-03-10'], { title: 'Fiber', amount: 40_000 }),
        ], fixedNow);
        expect(suggestion.nextDueDate.toISOString().slice(0, 10)).toBe('2026-04-28');
        expect(detectRecurringExpenses(matching.slice(0, 2), fixedNow)).toEqual([]);
        expect(detectRecurringExpenses([...matching.slice(0, 2), { ...matching[2], amount: 11_001 }], fixedNow)).toEqual([]);
        expect(detectRecurringExpenses([...matching.slice(0, 2), { ...matching[2], categoryId: 'different-category' }], fixedNow)).toEqual([]);
        expect(detectRecurringExpenses(records(['2026-03-01', '2026-03-02', '2026-03-03']), fixedNow)).toEqual([]);
    });
});

describe('confirmed recurring reminders', () => {
    const db = useTestDatabase();
    const endpoint = '/api/recurring';
    const now = new Date();
    const today = utcDay(now);

    async function seed(userId, count = 3, type = 'expense') {
        await Transaction.create([-20, -13, -6].slice(0, count).map((days, index) => ({
            userId, categoryId: type === 'expense' ? db.categories.food : db.categories.salary,
            title: ['Planned meal January 2', 'Planned meal payment', 'Planned meal renewal'][index], type,
            amount: [10_000, 10_300, 10_500][index], date: new Date(today + days * DAY_MS),
        })));
    }

    it('scopes detection and confirmation, deduplicates before each due date, and never records a payment', async () => {
        await client(db.app).get(endpoint).expect(401);
        const { agent, user } = await registerAgent(db.app, 'RecurringOwner');
        const { agent: other, user: otherUser } = await registerAgent(db.app, 'RecurringOther');
        await seed(user.id);
        await seed(otherUser.id, 2);
        await seed(otherUser.id, 3, 'income');

        const { body } = await agent.get(endpoint).query({ userId: otherUser.id }).expect(200);
        expect(body.schedules).toEqual([]);
        expect(body.suggestions).toHaveLength(1);
        const { patternKey, occurrences } = body.suggestions[0];
        expect(occurrences).toHaveLength(3);
        expect(await RecurringReminderJob.countDocuments({ userId: user.id })).toBe(0);
        await other.get(endpoint).expect(200, { schedules: [], suggestions: [] });
        await other.post(endpoint).send({ patternKey }).expect(404);
        await agent.post(endpoint).send({ patternKey, userId: otherUser.id }).expect(400);

        const confirmations = await Promise.all([agent.post(endpoint).send({ patternKey }), agent.post(endpoint).send({ patternKey })]);
        expect(confirmations.map(({ status }) => status).sort()).toEqual([200, 201]);
        const { schedule } = confirmations[0].body;
        expect(confirmations[1].body.schedule.id).toBe(schedule.id);
        expect(schedule).toMatchObject({ frequency: 'weekly', amount: 10_300, active: true });
        expect((await agent.get(endpoint).expect(200)).body.suggestions).toEqual([]);
        expect(await Transaction.countDocuments({ userId: user.id })).toBe(3);

        const due = +new Date(schedule.nextDueDate);
        expect(due).toBe(today + DAY_MS);
        await processRecurringReminders(new Date(due - DAY_MS - 1), user.id);
        expect(await Notification.countDocuments({ userId: user.id })).toBe(0);
        await Promise.all([
            processRecurringReminders(new Date(due - DAY_MS), user.id),
            processRecurringReminders(new Date(due - DAY_MS), user.id),
        ]);
        const alerts = await Notification.find({ userId: user.id, type: 'recurring_reminder' }).lean();
        expect(alerts).toHaveLength(1);
        expect(+alerts[0].recurringDueDate).toBe(due);
        expect(+alerts[0].createdAt).toBe(due - DAY_MS);
        expect(await Notification.countDocuments({ userId: otherUser.id })).toBe(0);
        await agent.delete('/api/notifications/' + alerts[0]._id).expect(204);
        await processRecurringReminders(new Date(due - DAY_MS + 1000), user.id);
        expect(await Notification.countDocuments({ userId: user.id })).toBe(1);

        await processRecurringReminders(new Date(due + 6 * DAY_MS), user.id);
        expect(await Notification.countDocuments({ userId: user.id })).toBe(2);
        await other.patch(`${endpoint}/${schedule.id}/stop`).expect(404);
        await agent.patch(`${endpoint}/${schedule.id}/stop`).expect(200);
        await processRecurringReminders(new Date(due + 13 * DAY_MS), user.id);
        expect(await Notification.countDocuments({ userId: user.id })).toBe(2);
        expect(await Transaction.countDocuments({ userId: user.id })).toBe(3);
    });

    it('skips a missed reminder window and cleans up schedules and jobs with the account', async () => {
        const { agent, user } = await registerAgent(db.app, 'RecurringMissed');
        await seed(user.id);
        const { body } = await agent.get(endpoint).expect(200);
        const { body: { schedule } } = await agent.post(endpoint).send({ patternKey: body.suggestions[0].patternKey }).expect(201);
        const due = +new Date(schedule.nextDueDate);
        await processRecurringReminders(new Date(due + 2 * DAY_MS), user.id);
        expect(await Notification.countDocuments({ userId: user.id })).toBe(0);
        const stored = await RecurringTransaction.findOne({ _id: schedule.id, userId: user.id });
        expect(+stored.nextDueDate).toBe(due + 7 * DAY_MS);
        const { body: archive } = await agent.get('/api/users/me/export').expect(200);
        expect(archive.recurringTransactions).toHaveLength(1);
        await agent.delete('/api/users/me').send({ currentPassword: password }).expect(204);
        expect(await RecurringTransaction.countDocuments({ userId: user.id })).toBe(0);
        expect(await RecurringReminderJob.countDocuments({ userId: user.id })).toBe(0);
    });
});
