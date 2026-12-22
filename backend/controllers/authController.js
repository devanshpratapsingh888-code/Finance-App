import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import User from '../models/User.js';
import RefreshToken from '../models/RefreshToken.js';
import PendingRegistration from '../models/PendingRegistration.js';
import { isResetEmailConfigured, sendRegistrationEmail } from '../utils/resetEmail.js';
import { clearSessionCookies, getRefreshTokenHash, issueSession, revokeSession, rotateSession } from '../utils/session.js';
import { BCRYPT_COST, isValidEmail, passwordError, publicUser } from '../utils/userAccount.js';

const DUMMY_PASSWORD_HASH = await bcrypt.hash(randomBytes(32).toString('base64url'), BCRYPT_COST);
const INVALID_CREDENTIALS = { message: 'Invalid email or password' };
const INVALID_REFRESH = { message: 'Invalid or expired refresh token' };
const INVALID_REGISTRATION = { message: 'This verification link is invalid or expired. Request a new link.' };
const REGISTRATION_ACCEPTED = { message: 'If this address can be registered, we’ll email you a verification link.' };
const REGISTRATION_MINUTES = 15;

function asString(value) {
    if (['string', 'number', 'boolean'].includes(typeof value)) return String(value);
    return '';
}

function readCredentials(body = {}) {
    return {
        email: asString(body?.email).trim().toLowerCase(),
        password: asString(body?.password),
    };
}

function credentialError(email, password) {
    if (!isValidEmail(email)) return 'Enter a valid email address';
    return passwordError(password);
}

export function validateRegistrationEmail(req, res, next) {
    const { email } = readCredentials(req.body);
    if (!isValidEmail(email)) return res.status(400).json({ message: 'Enter a valid email address' });
    req.registrationEmail = email;
    next();
}

const hashRegistrationToken = (token) => createHash('sha256').update(token).digest('hex');

async function sendVerification(email) {
    if (await User.exists({ email })) return;
    const token = randomBytes(32).toString('base64url');
    await PendingRegistration.create({
        email, tokenHash: hashRegistrationToken(token),
        expiresAt: new Date(Date.now() + REGISTRATION_MINUTES * 60_000),
    });
    await sendRegistrationEmail(email, token, REGISTRATION_MINUTES);
}

export function register(req, res) {
    if (!isResetEmailConfigured()) return res.status(503).json({ message: 'Registration email is temporarily unavailable.' });
    const email = req.registrationEmail;
    res.status(202).json(REGISTRATION_ACCEPTED);
    setImmediate(() => {
        void sendVerification(email).catch(() => console.error(JSON.stringify({ event: 'registration_delivery_failed' })));
    });
}

export async function verifyRegistration(req, res) {
    const { token, password } = req.body ?? {};
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return res.status(400).json(INVALID_REGISTRATION);
    const name = asString(req.body?.name).trim();
    if (!name || name.length > 60) {
        return res.status(400).json({ message: 'Name must be between 1 and 60 characters' });
    }

    const message = passwordError(password);
    if (message) return res.status(400).json({ message });

    const tokenHash = hashRegistrationToken(token);
    const activeToken = () => ({ tokenHash, expiresAt: { $gt: new Date() } });
    if (!await PendingRegistration.exists(activeToken())) return res.status(400).json(INVALID_REGISTRATION);
    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
    let user;
    try {
        user = await mongoose.connection.transaction(async (session) => {
            const pending = await PendingRegistration.findOneAndDelete(activeToken(), { session });
            if (!pending) return null;
            const [created] = await User.create([{ name, email: pending.email, password: passwordHash }], { session });
            await PendingRegistration.deleteMany({ email: pending.email }, { session });
            return created;
        });
    } catch (error) {
        if (error.code !== 11000) throw error;
        return res.status(400).json(INVALID_REGISTRATION);
    }

    if (!user) return res.status(400).json(INVALID_REGISTRATION);
    if (!await issueSession(res, user._id, user.sessionVersion)) return res.status(401).json(INVALID_CREDENTIALS);
    console.info(JSON.stringify({ event: 'registration_verified' }));
    res.status(201).json({ user: publicUser(user) });
}

export async function login(req, res) {
    const { email, password } = readCredentials(req.body);
    const message = credentialError(email, password);
    if (message) return res.status(400).json({ message });

    const user = await User.findOne({ email }).select('+password +sessionVersion');
    const passwordMatches = await bcrypt.compare(password, user?.password ?? DUMMY_PASSWORD_HASH);
    if (!user || !passwordMatches) {
        console.warn(JSON.stringify({ event: 'login_denied' }));
        return res.status(401).json(INVALID_CREDENTIALS);
    }

    if (!await issueSession(res, user._id, user.sessionVersion ?? 0)) return res.status(401).json(INVALID_CREDENTIALS);
    console.info(JSON.stringify({ event: 'login_succeeded' }));
    res.json({ user: publicUser(user) });
}

export async function refresh(req, res) {
    const tokenHash = getRefreshTokenHash(req.cookies?.refreshToken);
    if (!tokenHash) return res.status(401).json(INVALID_REFRESH);

    const session = await RefreshToken.findOne({ tokenHash, expiresAt: { $gt: new Date() } });
    if (!session) return res.status(401).json(INVALID_REFRESH);

    const user = await User.findById(session.userId).select('+sessionVersion');
    if (!user || !await rotateSession(res, session, user.sessionVersion ?? 0)) return res.status(401).json(INVALID_REFRESH);

    res.json({ user: publicUser(user) });
}

export async function logout(req, res) {
    const result = await revokeSession(req.cookies);
    if (result?.deletedCount) console.info(JSON.stringify({ event: 'session_revoked' }));
    clearSessionCookies(res);
    res.sendStatus(204);
}

export async function me(req, res) {
    const user = await User.findById(req.userId);
    if (!user) return res.status(401).json({ message: 'Authentication required' });
    res.json({ user: publicUser(user) });
}
