import User from '../models/User.js';
import RefreshToken from '../models/RefreshToken.js';
import { ACCESS_AUDIENCE, sessionClaims } from '../utils/session.js';
import { sessionVersionFilter } from '../utils/userAccount.js';

export async function requireAuth(req, res, next) {
    const claims = sessionClaims(req.cookies?.accessToken, ACCESS_AUDIENCE);
    if (!claims || !Number.isSafeInteger(claims.ver) || claims.ver < 0) {
        return res.status(401).json({ message: 'Authentication required' });
    }

    const [user, session] = await Promise.all([
        User.exists({ _id: claims.sub, ...sessionVersionFilter(claims.ver) }),
        RefreshToken.exists({ _id: claims.sid, userId: claims.sub, expiresAt: { $gt: new Date() } }),
    ]);
    if (!user || !session) {
        return res.status(401).json({ message: 'Authentication required' });
    }

    req.userId = claims.sub;
    req.sessionVersion = claims.ver;
    next();
}
