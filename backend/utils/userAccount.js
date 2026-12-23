import User from '../models/User.js';
import RefreshToken from '../models/RefreshToken.js';

export const BCRYPT_COST = 12;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email) {
    return typeof email === 'string' && email.length <= 254 && EMAIL_PATTERN.test(email);
}

export function passwordError(password) {
    if (typeof password !== 'string' || [...password].length < 8 || Buffer.byteLength(password) > 72) {
        return 'Password must have at least 8 characters and at most 72 bytes';
    }
    return null;
}

export function publicUser(user) {
    return {
        id: user.id,
        name: user.name,
        email: user.email,
        currency: user.currency,
        timezone: user.timezone,
        aiConsent: user.aiConsent === true,
        monthlySummaryConsent: user.aiConsent === true && user.monthlySummaryConsent === true,
    };
}

export function sessionVersionFilter(version) {
    return version === 0 ? { $or: [{ sessionVersion: 0 }, { sessionVersion: { $exists: false } }] } : { sessionVersion: version };
}

export async function lockUserWrites(userId, version, session) {
    // Serialize account deletion and session revocation with writes that can create owned records.
    const result = await User.updateOne(
        { _id: userId, ...sessionVersionFilter(version) },
        { $inc: { __v: 1 } },
        { session, timestamps: false },
    );
    return result.matchedCount === 1;
}

export async function replacePassword(userId, filter, passwordHash, session) {
    const result = await User.updateOne({ ...filter, _id: userId }, {
        $set: { password: passwordHash },
        $inc: { sessionVersion: 1 },
        $unset: { passwordResetHash: '', passwordResetExpires: '' },
    }, { session, runValidators: true });
    if (!result.matchedCount) return false;

    await RefreshToken.deleteMany({ userId }, { session });
    return true;
}
