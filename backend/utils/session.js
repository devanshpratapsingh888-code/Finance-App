import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import RefreshToken from '../models/RefreshToken.js';
import { lockUserWrites } from './userAccount.js';

const ACCESS_TOKEN_SECONDS = 15 * 60;
const REFRESH_TOKEN_MS = 7 * 24 * 60 * 60 * 1000;
export const ACCESS_AUDIENCE = 'fintrack-access';
const LOGOUT_AUDIENCE = 'fintrack-logout';

export function getJwtSecret() {
    const secret = process.env.JWT_SECRET;
    if (!secret || Buffer.byteLength(secret) < 32) {
        throw new Error('JWT_SECRET must be at least 32 bytes');
    }
    return secret;
}

export function getRefreshTokenHash(token) {
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
    return createHash('sha256').update(token).digest('hex');
}

function createSessionTokens(userId, sessionId, version) {
    const claims = { sid: String(sessionId) };
    const signing = {
        algorithm: 'HS256',
        subject: String(userId),
    };
    const secret = getJwtSecret();
    const accessToken = jwt.sign({ ...claims, ver: version }, secret, {
        ...signing, audience: ACCESS_AUDIENCE, expiresIn: ACCESS_TOKEN_SECONDS,
    });
    const logoutToken = jwt.sign(claims, secret, {
        ...signing, audience: LOGOUT_AUDIENCE, expiresIn: REFRESH_TOKEN_MS / 1000,
    });
    const refreshToken = randomBytes(32).toString('base64url');
    return {
        accessToken,
        logoutToken,
        refreshToken,
        tokenHash: getRefreshTokenHash(refreshToken),
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_MS),
    };
}

function sessionCookieOptions(path) {
    return {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path,
    };
}

function setSessionCookies(res, { accessToken, refreshToken, logoutToken }) {
    res.cookie('accessToken', accessToken, {
        ...sessionCookieOptions('/'),
        maxAge: ACCESS_TOKEN_SECONDS * 1000,
    });
    res.cookie('refreshToken', refreshToken, {
        ...sessionCookieOptions('/api/auth'),
        maxAge: REFRESH_TOKEN_MS,
    });
    res.cookie('logoutToken', logoutToken, {
        ...sessionCookieOptions('/api/auth'),
        maxAge: REFRESH_TOKEN_MS,
    });
}

export function sessionClaims(token, audience) {
    try {
        const claims = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'], audience });
        if (typeof claims?.sub === 'string' && mongoose.isObjectIdOrHexString(claims.sub) &&
            typeof claims.sid === 'string' && mongoose.isObjectIdOrHexString(claims.sid) &&
            Number.isInteger(claims.exp)) return claims;
    } catch {
        return null;
    }
    return null;
}

export async function revokeSession(cookies) {
    const claims = sessionClaims(cookies?.logoutToken, LOGOUT_AUDIENCE);
    if (claims) {
        return RefreshToken.deleteOne({ _id: claims.sid, userId: claims.sub });
    }

    // A browser with a pre-upgrade session only has the refresh cookie.
    const tokenHash = getRefreshTokenHash(cookies?.refreshToken);
    if (tokenHash) {
        const session = await RefreshToken.findOne({ tokenHash }).select('userId').lean();
        if (session) return RefreshToken.deleteOne({ _id: session._id, userId: session.userId, tokenHash });
    }
    return null;
}

export async function issueSession(res, userId, version) {
    const sessionId = new mongoose.Types.ObjectId();
    const tokens = createSessionTokens(userId, sessionId, version);
    const created = await mongoose.connection.transaction(async (session) => {
        if (!await lockUserWrites(userId, version, session)) return false;
        await RefreshToken.create([{ _id: sessionId, userId, tokenHash: tokens.tokenHash, expiresAt: tokens.expiresAt }], { session });
        return true;
    });
    if (!created) return false;
    setSessionCookies(res, tokens);
    return true;
}

export async function rotateSession(res, { _id, userId, tokenHash }, version) {
    const tokens = createSessionTokens(userId, _id, version);
    const result = await RefreshToken.updateOne(
        { _id, userId, tokenHash, expiresAt: { $gt: new Date() } },
        { $set: { tokenHash: tokens.tokenHash, expiresAt: tokens.expiresAt } },
    );
    if (result.matchedCount !== 1) return false;

    setSessionCookies(res, tokens);
    return true;
}

export function clearSessionCookies(res) {
    res.clearCookie('accessToken', sessionCookieOptions('/'));
    res.clearCookie('refreshToken', sessionCookieOptions('/api/auth'));
    res.clearCookie('logoutToken', sessionCookieOptions('/api/auth'));
}
