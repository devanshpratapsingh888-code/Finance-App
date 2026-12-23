import { createHash } from 'node:crypto';

export const DAY_MS = 86_400_000;
const calendarMonths = { monthly: 1, yearly: 12 };
const tolerance = { weekly: 1, monthly: 3, yearly: 7 };
const frequencies = ['weekly', 'monthly', 'yearly'];
const generic = new Set(['payment', 'subscription', 'renewal', 'bill', 'invoice', 'expense']);
const months = new Set('jan january feb february mar march apr april may jun june jul july aug august sep sept september oct october nov november dec december'.split(' '));

export function utcDay(date) {
    return Math.floor(+date / DAY_MS) * DAY_MS;
}

function titleKey(title) {
    const words = title.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
    return words.filter((word, index) => !/^\p{N}+$/u.test(word) && !generic.has(word) &&
        (!months.has(word) || (index === 0 && !/^\p{N}+$/u.test(words[1] ?? ''))))
        .join(' ');
}

function lastDayOfMonth(date) {
    const next = new Date(date);
    next.setUTCMonth(next.getUTCMonth() + 1, 0);
    return next.getUTCDate();
}

export function shiftRecurringDate(date, schedule, intervals = 1) {
    if (schedule.frequency === 'weekly') return new Date(+date + intervals * 7 * DAY_MS);
    const target = new Date(date);
    target.setUTCMonth(target.getUTCMonth() + intervals * calendarMonths[schedule.frequency], 1);
    const last = lastDayOfMonth(target);
    target.setUTCDate(schedule.monthEnd ? last : Math.min(last, schedule.anchorDay));
    return target;
}

export function firstUpcomingDate(date, schedule, now) {
    const today = utcDay(now);
    if (+date >= today) return date;
    const current = new Date(today);
    const months = (current.getUTCFullYear() - date.getUTCFullYear()) * 12 + current.getUTCMonth() - date.getUTCMonth();
    const intervals = schedule.frequency === 'weekly'
        ? Math.floor((today - +date) / (7 * DAY_MS))
        : Math.floor(months / calendarMonths[schedule.frequency]);
    const next = shiftRecurringDate(date, schedule, intervals);
    return +next >= today ? next : shiftRecurringDate(date, schedule, intervals + 1);
}

function amountsMatch(amounts) {
    const lowest = BigInt(Math.min(...amounts));
    const highest = BigInt(Math.max(...amounts));
    return highest * 10n <= lowest * 11n;
}

function* near(byDate, expected, wiggle) {
    for (let offset = 0; offset <= wiggle; offset += 1) {
        yield* byDate.get(+expected - offset * DAY_MS) ?? [];
        if (offset) yield* byDate.get(+expected + offset * DAY_MS) ?? [];
    }
}

function findPattern(entries) {
    const byDate = new Map();
    for (const entry of entries) {
        const day = +entry.date;
        if (!byDate.has(day)) byDate.set(day, []);
        byDate.get(day).push(entry);
    }

    for (const recent of entries) {
        for (const frequency of frequencies) {
            const monthEnd = recent.date.getUTCDate() === lastDayOfMonth(recent.date);
            // Try month-end and fixed-day anchors when a last-day observation could be either.
            for (const useMonthEnd of frequency !== 'weekly' && monthEnd ? [true, false] : [false]) {
                const anchor = { frequency, anchorDay: recent.date.getUTCDate(), monthEnd: useMonthEnd };
                const previous = shiftRecurringDate(recent.date, anchor, -1);
                const oldest = shiftRecurringDate(recent.date, anchor, -2);
                for (const middle of near(byDate, previous, tolerance[frequency])) {
                    if (+middle.date >= +recent.date || !amountsMatch([recent.amount, middle.amount])) continue;
                    for (const first of near(byDate, oldest, tolerance[frequency])) {
                        const expectedMiddle = shiftRecurringDate(first.date, anchor);
                        if (+first.date >= +middle.date || Math.abs(+middle.date - +expectedMiddle) > tolerance[frequency] * DAY_MS ||
                            !amountsMatch([recent.amount, middle.amount, first.amount])) continue;
                        if (useMonthEnd && [first, middle].some(({ date }) => date.getUTCDate() !== lastDayOfMonth(date))) continue;
                        return { anchor, occurrences: [first, middle, recent] };
                    }
                }
            }
        }
    }
    return null;
}

export function detectRecurringExpenses(records, now) {
    const groups = new Map();
    for (const { categoryId, title, amount, date } of records) {
        if (!categoryId || typeof title !== 'string' || !Number.isSafeInteger(amount) || amount < 1) continue;
        const normalized = titleKey(title);
        const day = utcDay(date);
        if (!normalized || !Number.isFinite(day) || day > utcDay(now)) continue;
        const groupKey = JSON.stringify([String(categoryId), normalized]);
        if (!groups.has(groupKey)) groups.set(groupKey, []);
        groups.get(groupKey).push({ categoryId, title, amount, date: new Date(day) });
    }

    const suggestions = [];
    for (const [groupKey, entries] of groups) {
        if (entries.length < 3) continue;
        entries.sort((a, b) => +b.date - +a.date);
        const match = findPattern(entries);
        if (!match) continue;
        const { anchor, occurrences } = match;
        const recent = occurrences.at(-1);
        const predicted = shiftRecurringDate(recent.date, anchor);
        const patternKey = createHash('sha256').update(JSON.stringify([groupKey, anchor.frequency])).digest('hex');
        suggestions.push({
            patternKey, categoryId: String(recent.categoryId), title: recent.title,
            amount: occurrences.map(({ amount }) => amount).sort((a, b) => a - b)[1],
            ...anchor, nextDueDate: firstUpcomingDate(predicted, anchor, new Date(utcDay(now) + DAY_MS)),
            occurrences: occurrences.map(({ amount, date }) => ({ amount, date })),
        });
    }
    return suggestions.sort((a, b) => +a.nextDueDate - +b.nextDueDate || a.title.localeCompare(b.title));
}
