import mongoose from 'mongoose';

const schema = new mongoose.Schema({
    _id: String,
    hits: Number,
    resetAt: Date,
}, { versionKey: false });

schema.index({ resetAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model('RateLimitBucket', schema);
