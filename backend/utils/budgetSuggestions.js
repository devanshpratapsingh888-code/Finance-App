import { addMonths, monthKey } from './analyticsDates.js';

const HISTORY_MONTHS = 3;
const DEFAULT_GOAL_MONTHS = 12;
const DAY_MS = 86_400_000;
const maxPaise = BigInt(Number.MAX_SAFE_INTEGER);

function readPaise(value) {
    if (!Number.isSafeInteger(value) || value < 0) throw new RangeError('Unsupported paise amount');
    return BigInt(value);
}

function numberPaise(value) {
    if (value > maxPaise) throw new RangeError('Unsupported paise amount');
    return Number(value);
}

export function budgetSuggestionWindow(currentMonth) {
    const startDate = addMonths(currentMonth, 1);
    const endDate = new Date(+addMonths(startDate, 1) - DAY_MS);
    return {
        startDate, endDate, month: monthKey(startDate),
        expiresAt: new Date(+endDate + 3 * DAY_MS),
        historyStart: addMonths(currentMonth, -HISTORY_MONTHS),
    };
}

function goalReserve(goals, startDate) {
    let paise = 0n;
    let goalCount = 0;
    let undatedGoalCount = 0;
    for (const { targetAmount, currentAmount, deadline } of goals) {
        const remaining = readPaise(targetAmount) - readPaise(currentAmount);
        if (remaining <= 0n) continue;
        const months = BigInt(deadline
            ? Math.max(1, (deadline.getUTCFullYear() - startDate.getUTCFullYear()) * 12 +
                deadline.getUTCMonth() - startDate.getUTCMonth() + 1)
            : DEFAULT_GOAL_MONTHS);
        paise += (remaining + months - 1n) / months;
        goalCount += 1;
        if (!deadline) undatedGoalCount += 1;
    }
    return { paise, goalCount, undatedGoalCount };
}

export function buildBudgetSuggestions({ currentMonth, rows, goals, categories, covered, dismissed }) {
    const window = budgetSuggestionWindow(currentMonth);
    const historyMonths = [-3, -2, -1].map(offset => monthKey(addMonths(currentMonth, offset)));
    const expenseMonths = new Set();
    const byCategory = new Map();
    let income = 0n;
    let expense = 0n;

    for (const { _id: { month, type, categoryId }, paise } of rows) {
        if (!historyMonths.includes(month)) continue;
        const amount = readPaise(paise);
        if (type === 'income') {
            income += amount;
        } else if (amount > 0n) {
            expenseMonths.add(month);
            expense += amount;
            const id = String(categoryId);
            byCategory.set(id, (byCategory.get(id) ?? 0n) + amount);
        }
    }

    const base = {
        month: window.month,
        startDate: window.startDate.toISOString().slice(0, 10),
        endDate: window.endDate.toISOString().slice(0, 10),
        historyMonths,
        suggestions: [],
    };
    if (expenseMonths.size !== HISTORY_MONTHS) return { ...base, status: 'insufficient_history' };
    if (income === 0n) return { ...base, status: 'insufficient_income' };

    const divisor = BigInt(HISTORY_MONTHS);
    const reserve = goalReserve(goals, window.startDate);
    const averageIncome = income / divisor;
    const available = averageIncome > reserve.paise ? averageIncome - reserve.paise : 0n;
    const context = {
        ...base,
        averageIncomePaise: numberPaise(averageIncome),
        monthlyGoalReservePaise: numberPaise(reserve.paise),
        availablePaise: numberPaise(available),
        goalCount: reserve.goalCount,
        undatedGoalCount: reserve.undatedGoalCount,
    };
    if (!available) return { ...context, status: 'no_available_income' };

    const scaleDown = available * divisor < expense;
    const suggestions = categories.flatMap(({ _id, name }) => {
        const categoryId = String(_id);
        const historical = byCategory.get(categoryId);
        if (!historical || covered.has(categoryId) || dismissed.has(categoryId)) return [];
        const amount = scaleDown ? historical * available / expense : historical / divisor;
        if (amount < 1n) return [];
        return [{
            categoryId, categoryName: name, amount: numberPaise(amount),
            averageSpendingPaise: numberPaise(historical / divisor), reducedForIncome: scaleDown,
        }];
    }).sort((a, b) => b.amount - a.amount || a.categoryName.localeCompare(b.categoryName));
    return { ...context, status: 'ready', suggestions };
}
