const reportMonth = new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const percent = new Intl.NumberFormat('en-IN', { style: 'percent', maximumFractionDigits: 1 });

export function startOfOffsetMonth(month, offset) {
    const date = new Date(`${month}-01T00:00:00.000Z`);
    date.setUTCMonth(date.getUTCMonth() + offset);
    return date.toISOString().slice(0, 10);
}

export function formatReportMonth(month) {
    return reportMonth.format(new Date(`${month}-01T00:00:00.000Z`));
}

export function summarizeCashflow(rows = []) {
    const { income, expense } = rows.reduce((total, row) => ({
        income: total.income + row.Income,
        expense: total.expense + row.Expense,
    }), { income: 0, expense: 0 });
    const rate = income > 0 ? (income - expense) / income : 0;
    return { income, expense, savingsRate: percent.format(rate) };
}
