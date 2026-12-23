import { useId, useState } from 'react';
import { getApiErrorMessage } from '../../services/api';
import { formatINR } from '../../utils/money';
import { formatReportMonth } from '../../utils/reporting';
import { ReportState } from '../dashboard/ReportPanel';

const action = 'rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-50';
const emptyMessage = {
    insufficient_history: 'Record expenses in each of the last three complete months to get budget suggestions.',
    insufficient_income: 'Record income in the last three complete months to get budget suggestions.',
    no_available_income: 'Your recorded average monthly income is fully set aside for your active goals.',
    ready: 'There are no new categories to suggest for this month.',
};

function budgetFields(suggestion, report) {
    return {
        categoryId: suggestion.categoryId, amount: suggestion.amount, period: 'monthly',
        startDate: report.startDate, endDate: report.endDate,
    };
}

export default function BudgetSuggestions({ report, canEdit, onAccept, onEdit, onDismiss }) {
    const titleId = useId();
    const [pending, setPending] = useState(null);
    const [error, setError] = useState('');
    const data = report.data;

    async function apply(operation, categoryId, kind) {
        if (pending) return;
        setError('');
        setPending({ categoryId, kind });
        try {
            await operation();
        } catch (requestError) {
            setError(getApiErrorMessage(requestError, 'Could not update this suggestion. Please try again.'));
        } finally {
            setPending(null);
        }
    }

    return (
        <section className="min-w-0 space-y-4 rounded-xl border border-gray-100 bg-white p-4 shadow-sm sm:p-5" aria-labelledby={titleId}>
            <div>
                <h2 id={titleId} className="text-lg font-bold text-gray-900">Suggested budgets</h2>
                {data && <p className="mt-1 text-sm text-gray-600">Monthly limits for {formatReportMonth(data.month)}</p>}
            </div>
            <ReportState report={report} loadingText="Loading budget suggestions…">
                {data && (
                    <>
                        {data.averageIncomePaise !== undefined && (
                            <dl className="grid gap-2 sm:grid-cols-3">
                                {[
                                    ['Average monthly income', data.averageIncomePaise],
                                    ['Monthly set-aside for goals', data.monthlyGoalReservePaise],
                                    ['Available after goals', data.availablePaise],
                                ].map(([label, amount]) => (
                                    <div key={label} className="min-w-0 rounded-lg bg-gray-50 p-3">
                                        <dt className="text-xs text-gray-600">{label}</dt>
                                        <dd className="mt-1 break-words font-semibold tabular-nums text-gray-900">{formatINR(amount)}</dd>
                                    </div>
                                ))}
                            </dl>
                        )}
                        {data.undatedGoalCount > 0 && (
                            <p className="text-sm text-gray-600">For goals without a deadline, the monthly set-aside spreads the remaining amount over 12 months.</p>
                        )}
                        {data.suggestions.length ? (
                            <ul className="grid gap-3 xl:grid-cols-2">
                                {data.suggestions.map((suggestion) => {
                                    const { categoryId, categoryName, amount, averageSpendingPaise, reducedForIncome } = suggestion;
                                    const draft = budgetFields(suggestion, data);
                                    const currentAction = pending?.categoryId === categoryId ? pending.kind : null;
                                    return (
                                        <li key={categoryId} className="min-w-0 space-y-3 rounded-lg border border-gray-200 p-4">
                                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                                                <h3 className="min-w-0 break-words font-semibold text-gray-900">{categoryName}</h3>
                                                <p className="min-w-0 break-words font-bold tabular-nums text-primary">{formatINR(amount)}</p>
                                            </div>
                                            <p className="text-sm text-gray-700">
                                                You averaged {formatINR(averageSpendingPaise)} in this category over the last three complete months.
                                                {reducedForIncome && ' The limit is lower because recorded spending exceeded the income available after goal set-asides.'}
                                            </p>
                                            <div className="flex flex-wrap items-center gap-2">
                                                <button type="button" disabled={Boolean(pending)} aria-label={`Accept ${categoryName} suggestion`}
                                                    onClick={() => apply(() => onAccept(draft), categoryId, 'accept')}
                                                    className={`${action} bg-primary text-white hover:bg-primary-hover`}>
                                                    {currentAction === 'accept' ? 'Saving…' : 'Accept'}
                                                </button>
                                                <button type="button" disabled={Boolean(pending) || !canEdit} aria-label={`Edit ${categoryName} suggestion`}
                                                    onClick={() => onEdit(draft)} className={`${action} text-primary hover:bg-primary/10`}>Edit</button>
                                                <button type="button" disabled={Boolean(pending)} aria-label={`Dismiss ${categoryName} suggestion`}
                                                    onClick={() => apply(() => onDismiss(categoryId, data.month), categoryId, 'dismiss')}
                                                    className={`${action} text-gray-600 hover:bg-gray-100`}>
                                                    {currentAction === 'dismiss' ? 'Dismissing…' : 'Dismiss'}
                                                </button>
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        ) : <p className="text-sm text-gray-600">{emptyMessage[data.status]}</p>}
                    </>
                )}
            </ReportState>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        </section>
    );
}
