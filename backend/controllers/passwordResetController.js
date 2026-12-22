import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import User from '../models/User.js';
import { isResetEmailConfigured, sendResetEmail } from '../utils/resetEmail.js';
import { clearSessionCookies } from '../utils/session.js';
import { BCRYPT_COST, isValidEmail, passwordError, replacePassword } from '../utils/userAccount.js';

const RESET_MINUTES = 15;
const REQUEST_ACCEPTED = { message: 'If an account exists for that email, we’ll send a password reset link.' };
const INVALID_RESET = { message: 'This password reset link is invalid or expired. Request a new link.' };

function hashToken(token) {
    return createHash('sha256').update(token).digest('hex');
}

export function validateResetEmail(req, res, next) {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!isValidEmail(email)) return res.status(400).json({ message: 'Enter a valid email address' });
    req.resetEmail = email;
    next();
}

async function issueResetEmail(email) {
    const token = randomBytes(32).toString('base64url');
    const user = await User.findOneAndUpdate({ email }, {
        $set: {
            passwordResetHash: hashToken(token),
            passwordResetExpires: new Date(Date.now() + RESET_MINUTES * 60 * 1000),
        },
    }, { returnDocument: 'after', timestamps: false }).select('email');

    if (user) await sendResetEmail(user.email, token, RESET_MINUTES);
}

export function forgotPassword(req, res) {
    res.set('Cache-Control', 'no-store');
    if (!isResetEmailConfigured()) {
        return res.status(503).json({ message: 'Password reset email is temporarily unavailable.' });
    }

    // Keep lookup and delivery latency out of the response, regardless of whether an account exists.
    res.status(202).json(REQUEST_ACCEPTED);
    setImmediate(() => {
        void issueResetEmail(req.resetEmail).catch(() => console.error(JSON.stringify({ event: 'password_reset_delivery_failed' })));
    });
}

export async function resetPassword(req, res) {
    res.set('Cache-Control', 'no-store');
    const { token, newPassword } = req.body ?? {};
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return res.status(400).json(INVALID_RESET);
    const message = passwordError(newPassword);
    if (message) return res.status(400).json({ message });

    const passwordResetHash = hashToken(token);
    const matchingToken = () => ({ passwordResetHash, passwordResetExpires: { $gt: new Date() } });
    const user = await User.findOne(matchingToken()).select('_id').lean();
    if (!user) return res.status(400).json(INVALID_RESET);

    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);
    const changed = await mongoose.connection.transaction((session) =>
        replacePassword(user._id, matchingToken(), passwordHash, session));
    if (!changed) return res.status(400).json(INVALID_RESET);

    clearSessionCookies(res);
    console.info(JSON.stringify({ event: 'password_reset_completed' }));
    res.sendStatus(204);
}
