import { describe, expect, it } from 'vitest';
import { buildSpendingForecast } from '../utils/spendingForecast.js';

const currentMonth = new Date('2026-01-01T00:00:00.000Z');
const months = ['2025-10', '2025-11', '2025-12'];

function spending(name, paise, categoryId = name) {
    return paise.flatMap((amount, index) => amount === null ? [] : [{
        month: months[index], categoryId, name, paise: amount,
    }]);
}

describe('weighted spending forecast', () => {
    it('weights the newest complete month most and reconciles rounded categories to the target total', () => {
        const result = buildSpendingForecast(currentMonth, [
            ...spending('Food', [200_000, 300_000, 400_000]),
            ...spending('Transport', [100_000, 300_000, 500_000]),
        ]);

        expect(result).toMatchObject({
            status: 'ready', targetMonth: '2026-02', forecastPaise: 700_000, confidence: 'low',
            history: months.map((month, index) => ({ month, paise: [300_000, 600_000, 900_000][index] })),
            trend: { direction: 'up', changePaise: 600_000 },
        });
        expect(result.categories.map(({ name, forecastPaise }) => [name, forecastPaise])).toEqual([
            ['Transport', 366_667], ['Food', 333_333],
        ]);
        expect(result.categories.reduce((total, category) => total + category.forecastPaise, 0)).toBe(result.forecastPaise);
    });

    it('requires an expense in each of the exact three complete months', () => {
        const result = buildSpendingForecast(currentMonth, [
            ...spending('Food', [100, null, 300]),
            { categoryId: 'Food', name: 'Food', month: '2025-09', paise: 500 },
            { categoryId: 'Food', name: 'Food', month: '2026-01', paise: 600 },
        ]);
        expect(result).toEqual({
            status: 'insufficient_history', targetMonth: '2026-02', forecastPaise: null,
            confidence: null, trend: null, categories: [],
            history: months.map((month, index) => ({ month, paise: [100, null, 300][index] })),
        });
        expect(buildSpendingForecast(currentMonth, []).history.every(({ paise }) => paise === null)).toBe(true);
    });

    it('counts an absent category as zero in months with expense records', () => {
        const result = buildSpendingForecast(currentMonth, [
            ...spending('Food', [1, 1, 1]),
            ...spending('Transport', [null, null, 1]),
        ]);
        expect(result.forecastPaise).toBe(2);
        expect(result.categories.find(({ name }) => name === 'Transport')).toMatchObject({
            forecastPaise: 1, confidence: 'low', trend: { direction: 'up', changePaise: 1 },
            history: months.map((month, index) => ({ month, paise: [0, 0, 1][index] })),
        });
    });

    it.each([
        [[90, 100, 110], 'high', 'up', 20],
        [[125, 100, 75], 'medium', 'down', -50],
        [[126, 100, 74], 'low', 'down', -52],
        [[100, 100, 100], 'high', 'flat', 0],
    ])('labels confidence and trend from the observed history %j', (series, confidence, direction, changePaise) => {
        const result = buildSpendingForecast(currentMonth, spending('Food', series));
        expect(result).toMatchObject({ confidence, trend: { direction, changePaise } });
    });

    it('preserves exact paise near the safe integer limit and rejects overflowing monthly sums', () => {
        const max = Number.MAX_SAFE_INTEGER;
        const rows = spending('Food', [max, max, max]);
        expect(buildSpendingForecast(currentMonth, rows).forecastPaise).toBe(max);
        expect(() => buildSpendingForecast(currentMonth, [...rows, ...spending('Transport', [1, null, null])])).toThrow(RangeError);
    });
});
