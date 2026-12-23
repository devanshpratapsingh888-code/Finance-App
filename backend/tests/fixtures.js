import { randomBytes } from 'node:crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, vi } from 'vitest';
import { createApp } from '../app.js';
import AIConversation from '../models/AIConversation.js';
import Budget from '../models/Budget.js';
import BudgetSuggestionDismissal from '../models/BudgetSuggestionDismissal.js';
import Category from '../models/Category.js';
import Goal from '../models/Goal.js';
import MonthlySpendingSummary from '../models/MonthlySpendingSummary.js';
import MonthlySummaryJob from '../models/MonthlySummaryJob.js';
import Notification from '../models/Notification.js';
import PendingRegistration from '../models/PendingRegistration.js';
import RateLimitBucket from '../models/RateLimitBucket.js';
import RecurringReminderJob from '../models/RecurringReminderJob.js';
import RecurringTransaction from '../models/RecurringTransaction.js';
import RefreshToken from '../models/RefreshToken.js';
import Transaction from '../models/Transaction.js';
import User from '../models/User.js';

const models = [AIConversation, Budget, BudgetSuggestionDismissal, Category, Goal, MonthlySpendingSummary, MonthlySummaryJob, Notification, PendingRegistration, RateLimitBucket, RecurringReminderJob, RecurringTransaction, RefreshToken, Transaction, User];
export const clientOrigin = 'http://127.0.0.1:5173';
export const password = randomBytes(18).toString('base64url');

const verificationMail = new Map();

export const client = (app) => request.agent(app).set('Origin', clientOrigin);

export async function verificationToken(email) {
    return vi.waitFor(() => {
        const token = verificationMail.get(email);
        if (!token) throw new Error('No local verification email received');
        return token;
    });
}

export function useTestDatabase() {
    let mongo;
    const dbName = `fintrack_test_${randomBytes(8).toString('hex')}`;
    const fixtures = {};

    beforeAll(async () => {
        vi.stubEnv('MONGO_URI', undefined);
        vi.stubEnv('JWT_SECRET', randomBytes(32).toString('hex'));
        vi.stubEnv('RESEND_API_KEY', 'test-only');
        vi.stubEnv('RESEND_FROM_EMAIL', 'fintrack@example.test');
        vi.stubEnv('CLIENT_URL', clientOrigin);
        vi.stubGlobal('fetch', async (url, options) => {
            if (url !== 'https://api.resend.com/emails') throw new Error('Unexpected fetch in integration test');
            const message = JSON.parse(options.body);
            const link = new URL(message.text.match(/https?:\/\/\S+/)[0]);
            const token = new URLSearchParams(link.hash.slice(1)).get('token');
            verificationMail.set(message.to[0], token);
            return new Response(null, { status: 200 });
        });
        mongo = await MongoMemoryReplSet.create({
            replSet: { count: 1, ip: '127.0.0.1', storageEngine: 'wiredTiger' },
        });

        const uri = mongo.getUri(dbName);
        const address = new URL(uri);
        if (address.protocol !== 'mongodb:' || address.hostname !== '127.0.0.1' ||
            address.pathname !== `/${dbName}`) {
            throw new Error('Integration tests require a disposable loopback MongoDB database');
        }

        await mongoose.connect(uri, { directConnection: true, serverSelectionTimeoutMS: 5_000 });
        await Promise.all(models.map((model) => model.init()));
    });

    beforeEach(async () => {
        if (mongoose.connection.host !== '127.0.0.1' || mongoose.connection.name !== dbName) {
            throw new Error('Refusing to clean a database outside this test run');
        }
        await Promise.all(models.map((model) => model.deleteMany({})));
        verificationMail.clear();
        const [food, salary, transport] = await Category.insertMany([
            { name: 'Food', type: 'expense', isDefault: true },
            { name: 'Salary', type: 'income', isDefault: true },
            { name: 'Transport', type: 'expense', isDefault: true },
        ]);
        fixtures.categories = { food: food.id, salary: salary.id, transport: transport.id };
        fixtures.app = createApp(clientOrigin);
    });

    afterAll(async () => {
        try {
            await mongoose.disconnect();
        } finally {
            vi.unstubAllEnvs();
            vi.unstubAllGlobals();
            await mongo?.stop();
        }
    });

    return fixtures;
}

export function credentials(name) {
    return { name, email: `${name.toLowerCase()}@example.test`, password };
}

export async function registerAgent(app, name) {
    const agent = client(app);
    const input = credentials(name);
    await agent.post('/api/auth/register').send({ email: input.email }).expect(202);
    const token = await verificationToken(input.email);
    const response = await agent.post('/api/auth/verify-email').send({ token, name, password }).expect(201);
    return { agent, user: response.body.user, headers: response.headers };
}
