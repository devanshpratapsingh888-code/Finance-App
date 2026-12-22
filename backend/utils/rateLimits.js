import { createHash } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import RateLimitBucket from '../models/RateLimitBucket.js';

class MongoRateLimitStore {
    constructor(prefix) {
        this.prefix = `${prefix}:`;
    }

    init({ windowMs }) {
        this.windowMs = windowMs;
    }

    async increment(key) {
        const id = this.prefix + createHash('sha256').update(key).digest('hex');
        const expired = { $lte: [{ $ifNull: ['$resetAt', new Date(0)] }, '$$NOW'] };
        const update = [{
            $set: {
                hits: { $cond: [expired, 1, { $add: ['$hits', 1] }] },
                resetAt: { $cond: [expired, { $add: ['$$NOW', this.windowMs] }, '$resetAt'] },
            },
        }];
        const increment = () => RateLimitBucket.collection.findOneAndUpdate(
            { _id: id }, update, { upsert: true, returnDocument: 'after' },
        );
        let bucket;
        try {
            bucket = await increment();
        } catch (error) {
            if (error.code !== 11000) throw error;
            bucket = await increment();
        }
        return { totalHits: bucket.hits, resetTime: bucket.resetAt };
    }

    async decrement(key) {
        const id = this.prefix + createHash('sha256').update(key).digest('hex');
        await RateLimitBucket.updateOne({ _id: id, hits: { $gt: 0 } }, { $inc: { hits: -1 } });
    }

    async resetKey(key) {
        const id = this.prefix + createHash('sha256').update(key).digest('hex');
        await RateLimitBucket.deleteOne({ _id: id });
    }
}

export function requestLimit(bucket, limit, { windowMs = 15 * 60_000, keyGenerator, skip } = {}) {
    return rateLimit({
        windowMs, limit, keyGenerator, skip,
        store: new MongoRateLimitStore(bucket),
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        handler: (req, res) => {
            if (req.rateLimit.used === limit + 1) console.warn(JSON.stringify({ event: 'rate_limit_denied', bucket }));
            res.status(429).json({ message: 'Too many attempts. Try again later.' });
        },
    });
}

export function userLimit(bucket, limit, windowMs = 60_000) {
    return requestLimit(bucket, limit, { windowMs, keyGenerator: (req) => req.userId });
}

export function concurrentLimit(limit) {
    let active = 0;
    return (_req, res, next) => {
        if (active >= limit) {
            return res.set('Retry-After', '5').status(429).json({ message: 'The server is busy. Try again shortly.' });
        }
        active++;
        res.once('close', () => { active--; });
        next();
    };
}
