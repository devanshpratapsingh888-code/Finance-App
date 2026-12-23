import { addMonths, monthKey } from './analyticsDates.js';

const WEIGHTS = [1n, 2n, 3n]; // Oldest to newest.
const WEIGHT_SUM = 6n;
const MAX_PAISE = BigInt(Number.MAX_SAFE_INTEGER);

function amountToNumber(paise) {
    if (paise > MAX_PAISE) throw new RangeError('Spending totals exceed the supported amount.');
    return Number(paise);
}

function summarizeHistory(months, amounts) {
    return months.map((month, index) => ({
        month,
        paise: amounts[index] === null ? null : amountToNumber(amounts[index]),
    }));
}

function confidenceFor(amounts) {
    const figures = amounts.map(amountToNumber);
    const range = BigInt(Math.max(...figures) - Math.min(...figures));
    const total = amounts.reduce((sum, amount) => sum + amount, 0n);
    // Compare the range with 20% and 50% of the simple mean without rounding.
    if (range * 15n <= total) return 'high';
    if (range * 6n <= total) return 'medium';
    return 'low';
}

function trendFor(amounts) {
    const changePaise = Number(amounts[2] - amounts[0]);
    return { direction: changePaise > 0 ? 'up' : changePaise < 0 ? 'down' : 'flat', changePaise };
}

function weightedPaise(amounts) {
    return amounts.reduce((sum, amount, index) => sum + amount * WEIGHTS[index], 0n);
}

export function buildSpendingForecast(currentMonth, rows) {
    const months = [-3, -2, -1].map((offset) => monthKey(addMonths(currentMonth, offset)));
    const targetMonth = monthKey(addMonths(currentMonth, 1));
    const totals = [null, null, null];
    const byCategory = new Map();

    for (const { month, categoryId, name, paise } of rows) {
        const index = months.indexOf(month);
        if (index === -1) continue;
        if (!Number.isSafeInteger(paise) || paise < 1) throw new RangeError('Spending totals exceed the supported amount.');

        const amount = BigInt(paise);
        totals[index] = (totals[index] ?? 0n) + amount;
        const key = categoryId === null ? null : String(categoryId);
        if (!byCategory.has(key)) byCategory.set(key, { categoryId: key, name, amounts: [0n, 0n, 0n] });
        byCategory.get(key).amounts[index] += amount;
    }

    const history = summarizeHistory(months, totals);
    if (totals.includes(null)) {
        return { status: 'insufficient_history', targetMonth, history, forecastPaise: null, confidence: null, trend: null, categories: [] };
    }

    const roundedTotal = (weightedPaise(totals) + WEIGHT_SUM / 2n) / WEIGHT_SUM;
    const allocations = Array.from(byCategory.values(), ({ categoryId, name, amounts }) => {
        const numerator = weightedPaise(amounts);
        return {
            categoryId, name, history: summarizeHistory(months, amounts),
            confidence: confidenceFor(amounts), trend: trendFor(amounts),
            floor: numerator / WEIGHT_SUM, remainder: numerator % WEIGHT_SUM,
        };
    });
    // Allocate rounding paise by largest remainder so the category forecasts add up to the total.
    allocations.sort((a, b) => Number(b.remainder - a.remainder) ||
        (a.categoryId ?? '').localeCompare(b.categoryId ?? ''));
    const assigned = allocations.reduce((sum, category) => sum + category.floor, 0n);
    const extras = Number(roundedTotal - assigned);
    const categories = allocations.map(({ floor, remainder: _remainder, ...category }, index) => ({
        ...category, forecastPaise: amountToNumber(floor + (index < extras ? 1n : 0n)),
    })).sort((a, b) => b.forecastPaise - a.forecastPaise || a.name.localeCompare(b.name));

    return {
        status: 'ready', targetMonth, history, forecastPaise: amountToNumber(roundedTotal),
        confidence: confidenceFor(totals), trend: trendFor(totals), categories,
    };
}
