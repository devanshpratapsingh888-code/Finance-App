const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const transactionDate = new Intl.DateTimeFormat('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

export function rupeesToPaise(value) {
    const match = /^(\d*)(?:\.(\d{0,2}))?$/.exec(String(value).trim());
    if (!match || (!match[1] && !match[2])) return null;

    const [, whole, fraction = ''] = match;
    const paise = Number((whole || '0') + fraction.padEnd(2, '0'));
    return Number.isSafeInteger(paise) ? paise : null;
}

export function paiseToRupeeInput(paise) {
    const fraction = String(paise % 100).padStart(2, '0');
    return `${Math.trunc(paise / 100)}.${fraction}`;
}

export function formatINR(paise) {
    if (!Number.isSafeInteger(paise)) return '—';

    const fraction = String(Math.abs(paise % 100)).padStart(2, '0');
    return inr.formatToParts(Math.trunc(paise / 100))
        .map((part) => part.type === 'fraction' ? fraction : part.value).join('');
}

export function formatTransactionAmount(paise, type) {
    if (!Number.isSafeInteger(paise)) return '—';
    return type === 'income' ? `+${formatINR(paise)}` : formatINR(-paise);
}

export function transactionToTableRow(transaction, categoryName) {
    return {
        id: transaction.id,
        title: transaction.title,
        category: categoryName ?? '—',
        date: transactionDate.format(new Date(transaction.date)),
        amountPaise: transaction.amount,
        type: transaction.type,
        description: transaction.description,
        paymentMethod: transaction.paymentMethod,
        receiptId: transaction.receiptId,
        unusualSpending: transaction.unusualSpending,
    };
}
