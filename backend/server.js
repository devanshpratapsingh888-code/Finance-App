import 'dotenv/config';
import { createApp } from './app.js';
import mongoose from 'mongoose';
import AIConversation from './models/AIConversation.js';
import User from './models/User.js';
import RefreshToken from './models/RefreshToken.js';
import Category from './models/Category.js';
import Transaction from './models/Transaction.js';
import Budget from './models/Budget.js';
import Goal from './models/Goal.js';
import Notification from './models/Notification.js';
import PendingRegistration from './models/PendingRegistration.js';
import RateLimitBucket from './models/RateLimitBucket.js';
import Receipt from './models/Receipt.js';
import ReceiptCleanup from './models/ReceiptCleanup.js';
import { startReceiptCleanup } from './services/receiptStorage.js';
import { getJwtSecret } from './utils/session.js';

const port = Number(process.env.PORT ?? 5000);
const mongoUri = process.env.MONGO_URI;
const clientUrl = process.env.CLIENT_URL;
const production = process.env.NODE_ENV === 'production';
const trustedProxies = (process.env.TRUSTED_PROXIES ?? '').split(',').map((entry) => entry.trim()).filter(Boolean);
const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);

if (!mongoUri || !clientUrl || !Number.isInteger(port) || port < 1 || port > 65535) {
    console.error('Set MONGO_URI and CLIENT_URL, and use a valid PORT.');
    process.exit(1);
}

let clientOrigin;
try {
    const url = new URL(clientUrl);
    if ((production ? url.protocol !== 'https:' : !['http:', 'https:'].includes(url.protocol)) ||
        (!production && !localHosts.has(url.hostname)) ||
        url.username || url.password ||
        url.pathname !== '/' || url.search || url.hash) {
        throw new Error('Invalid origin');
    }
    clientOrigin = url.origin;
} catch {
    console.error(production ? 'CLIENT_URL must be an HTTPS origin in production.' :
        'CLIENT_URL must be a loopback origin in development. Use production mode and HTTPS for other hosts.');
    process.exit(1);
}

let app;
try {
    getJwtSecret();
    app = createApp(clientOrigin, { trustedProxies, production });
} catch (error) {
    console.error(error.message);
    process.exit(1);
}

try {
    await mongoose.connect(mongoUri);
    await Promise.all([
        User.init(), RefreshToken.init(), Category.init(), Transaction.init(), Budget.init(), Goal.init(), Notification.init(),
        PendingRegistration.init(), RateLimitBucket.init(), AIConversation.init(),
        Receipt.init(), ReceiptCleanup.init(),
    ]);
} catch {
    console.error('MongoDB connection or model initialization failed.');
    process.exit(1);
}

app.listen(port, () => {
    console.log(`FinTrack API listening on port ${port}`);
    startReceiptCleanup();
}).on('error', async () => {
    console.error(`Could not listen on port ${port}.`);
    process.exitCode = 1;
    await mongoose.disconnect();
});
