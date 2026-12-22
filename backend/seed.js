import 'dotenv/config';
import mongoose from 'mongoose';
import Category from './models/Category.js';

const defaults = {
    expense: [
        ['Food', 'utensils', '#ea580c'],
        ['Shopping', 'shopping-bag', '#db2777'],
        ['Transport', 'bus', '#2563eb'],
        ['Entertainment', 'clapperboard', '#7c3aed'],
        ['Rent', 'house', '#0891b2'],
        ['Healthcare', 'heart-pulse', '#dc2626'],
        ['Education', 'graduation-cap', '#4f46e5'],
        ['Bills', 'receipt', '#ca8a04'],
        ['Other', 'tag', '#64748b'],
    ],
    income: [
        ['Salary', 'wallet', '#16a34a'],
        ['Freelancing', 'laptop', '#0284c7'],
        ['Business', 'briefcase', '#0d9488'],
        ['Investment', 'trending-up', '#059669'],
        ['Gift', 'gift', '#c026d3'],
        ['Other', 'tag', '#64748b'],
    ],
};

if (!process.env.MONGO_URI) {
    console.error('Set MONGO_URI before seeding categories.');
    process.exit(1);
}

try {
    await mongoose.connect(process.env.MONGO_URI);
    await Category.init();

    const operations = Object.entries(defaults).flatMap(([type, entries]) => entries.map(([name, icon, color]) => ({
        updateOne: {
            filter: { userId: null, type, name },
            update: { $setOnInsert: { userId: null, type, name, icon, color, isDefault: true } },
            upsert: true,
        },
    })));
    const result = await Category.bulkWrite(operations);
    console.log(`Default categories ready. Added ${result.upsertedCount} of ${operations.length}.`);
} catch {
    console.error('Could not seed default categories.');
    process.exitCode = 1;
} finally {
    await mongoose.disconnect();
}
