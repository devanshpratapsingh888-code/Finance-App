import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true, maxlength: 60 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: {
        type: String,
        required: true,
        select: false,
        match: [/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/, 'Password must be a bcrypt hash'],
    },
    currency: { type: String, default: 'INR' },
    timezone: { type: String, default: 'Asia/Kolkata' },
    aiConsent: { type: Boolean, default: false },
    monthlySummaryConsent: { type: Boolean, default: false },
    aiUsageDay: { type: String, select: false },
    aiUsageCount: { type: Number, select: false },
    sessionVersion: { type: Number, default: 0, select: false },
    passwordResetHash: { type: String, select: false, index: true, sparse: true },
    passwordResetExpires: { type: Date, select: false },
}, { timestamps: true });

export default mongoose.model('User', userSchema);
