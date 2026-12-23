import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import createAuthRouter from './routes/authRoutes.js';
import categoryRoutes from './routes/categoryRoutes.js';
import transactionRoutes from './routes/transactionRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import budgetRoutes from './routes/budgetRoutes.js';
import goalRoutes from './routes/goalRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import userRoutes from './routes/userRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import recurringRoutes from './routes/recurringRoutes.js';
import { runScheduledJobs } from './routes/jobRoutes.js';

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

export function createApp(clientOrigin, { trustedProxies = [], production = process.env.NODE_ENV === 'production' } = {}) {
    const app = express();

    if (trustedProxies.length) app.set('trust proxy', trustedProxies);

    app.use(helmet());
    app.use('/api', (_req, res, next) => {
        res.set('Cache-Control', 'no-store');
        next();
    });
    app.use((req, res, next) => {
        if (production && !req.secure && req.path !== '/api/health') {
            return res.status(403).json({ message: 'HTTPS required' });
        }
        next();
    });
    // This exact endpoint authenticates the external scheduler independently of browser sessions.
    app.post('/api/internal/jobs/run', runScheduledJobs);
    app.use((req, res, next) => {
        if (safeMethods.has(req.method)) return next();
        let origin = req.get('Origin');
        if (origin === undefined) {
            try {
                origin = new URL(req.get('Referer')).origin;
            } catch {
                return res.status(403).json({ message: 'Origin required' });
            }
        }
        if (origin !== clientOrigin) {
            return res.status(403).json({ message: 'Origin not allowed' });
        }
        next();
    });
    app.use(cors({
        origin: (origin, callback) => callback(null, origin === clientOrigin),
        credentials: true,
    }));
    app.use(express.json({ limit: '100kb' }));
    app.use(cookieParser());

    app.get('/api/health', (_req, res) => {
        if (mongoose.connection.readyState !== 1) {
            return res.status(503).json({ ok: false });
        }
        res.json({ ok: true });
    });

    app.use('/api/auth', createAuthRouter());
    app.use('/api/categories', categoryRoutes);
    app.use('/api/transactions', transactionRoutes);
    app.use('/api/analytics', analyticsRoutes);
    app.use('/api/budgets', budgetRoutes);
    app.use('/api/goals', goalRoutes);
    app.use('/api/notifications', notificationRoutes);
    app.use('/api/users', userRoutes);
    app.use('/api/ai', aiRoutes);
    app.use('/api/recurring', recurringRoutes);

    app.use((_req, res) => {
        res.status(404).json({ message: 'Not found' });
    });

    app.use((error, _req, res, next) => {
        if (res.headersSent) return next(error);

        const status = error.status;
        if (Number.isInteger(status) && status >= 400 && status < 500) {
            const message = status === 413 ? 'Request body too large' : 'Invalid request';
            return res.status(status).json({ message });
        }

        console.error('Unhandled request error');
        res.status(500).json({ message: 'Internal server error' });
    });

    return app;
}
