const DEFAULT_TIMEZONE = 'Asia/Kolkata';
const DAY_MS = 24 * 60 * 60 * 1000;
const monthLabels = new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' });

function parseDay(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

export function parseAnalyticsDates(query) {
    const from = query.from === undefined ? null : parseDay(query.from);
    const to = query.to === undefined ? null : parseDay(query.to);
    if ((query.from !== undefined && !from) || (query.to !== undefined && !to)) {
        return { error: 'from and to must be valid dates in YYYY-MM-DD format' };
    }
    if (from && to && from > to) return { error: 'from must be on or before to' };

    return { from, until: to ? new Date(to.getTime() + DAY_MS) : null };
}

export function addMonths(month, count) {
    const shifted = new Date(month);
    shifted.setUTCMonth(shifted.getUTCMonth() + count, 1);
    return shifted;
}

export function monthKey(month) {
    return month.toISOString().slice(0, 7);
}

export function currentAnalyticsMonth(now, timezone = DEFAULT_TIMEZONE) {
    const options = { year: 'numeric', month: '2-digit' };
    let formatter;
    try {
        formatter = new Intl.DateTimeFormat('en-CA', { ...options, timeZone: timezone || DEFAULT_TIMEZONE });
    } catch (error) {
        if (!(error instanceof RangeError)) throw error;
        formatter = new Intl.DateTimeFormat('en-CA', { ...options, timeZone: DEFAULT_TIMEZONE });
    }
    const parts = formatter.formatToParts(now);
    const year = parts.find(({ type }) => type === 'year').value;
    const month = parts.find(({ type }) => type === 'month').value;
    return new Date(`${year}-${month}-01T00:00:00.000Z`);
}

export function dateMatch({ from, until }) {
    return {
        ...(from ? { $gte: from } : {}),
        ...(until ? { $lt: until } : {}),
    };
}

export function chartRange({ from, until }, currentMonth, yearly = false) {
    const lastDay = until ? new Date(until.getTime() - DAY_MS) : null;
    const month = addMonths(lastDay ?? currentMonth, 0);
    if (yearly) {
        const startOfYear = new Date(from ?? lastDay ?? currentMonth);
        startOfYear.setUTCMonth(0, 1);
        return { from: from ?? startOfYear, until: until ?? addMonths(startOfYear, 12) };
    }

    const lastMonth = from && from >= addMonths(currentMonth, 1) ? addMonths(from, 0) : currentMonth;
    return { from: from ?? addMonths(month, -6), until: until ?? addMonths(lastMonth, 1) };
}

export function listChartMonths({ from, until }) {
    const months = [];
    for (let month = addMonths(from, 0); month < until; month = addMonths(month, 1)) {
        if (months.length === 1200) return null;
        months.push({ month: monthKey(month), name: monthLabels.format(month) });
    }
    return months;
}
