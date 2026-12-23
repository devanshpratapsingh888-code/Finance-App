import { useId, useState } from 'react';
import toast from 'react-hot-toast';
import api, { getApiErrorMessage } from '../../services/api';
import { formatINR } from '../../utils/money';
import { ReportState } from './ReportPanel';

const dateLabel = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' });
const formatDate = (value) => dateLabel.format(new Date(value));
const buttonClass = 'rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-50';

export default function RecurringExpenses({ report }) {
    const titleId = useId();
    const [pending, setPending] = useState(null);
    const [error, setError] = useState('');
    const { schedules = [], suggestions = [] } = report.data ?? {};

    async function apply(key, request, message) {
        if (pending) return;
        setError('');
        setPending(key);
        try {
            await request();
            toast.success(message);
            report.retry();
        } catch (requestError) {
            setError(getApiErrorMessage(requestError, 'Could not update this reminder. Try again.'));
        } finally {
            setPending(null);
        }
    }

    return (
        <section aria-labelledby={titleId} className="mb-5 min-w-0 space-y-4 rounded-xl border border-gray-100 bg-white p-4 shadow-sm sm:p-5">
            <div>
                <h2 id={titleId} className="text-lg font-bold text-gray-900">Recurring expenses</h2>
                <p className="mt-1 text-sm text-gray-600">Confirm a repeat expense to get an in-app reminder one day before it’s due. Payments are recorded manually.</p>
            </div>
            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
            <ReportState report={report} loadingText="Checking for recurring expenses…">
                {suggestions.length > 0 && (
                    <ul aria-label="Suggested recurring expenses" className="grid gap-3 xl:grid-cols-2">
                        {suggestions.map(({ patternKey, title, amount, frequency, nextDueDate, occurrences }) => (
                            <li key={patternKey} className="min-w-0 space-y-2 rounded-lg border border-gray-200 p-4">
                                <div className="flex flex-wrap items-baseline justify-between gap-2">
                                    <h3 className="min-w-0 break-words font-semibold text-gray-900">{title}</h3>
                                    <p className="min-w-0 break-words font-bold tabular-nums text-primary">{formatINR(amount)}</p>
                                </div>
                                <p className="text-sm capitalize text-gray-600">{frequency} · Expected {formatDate(nextDueDate)}</p>
                                <p className="text-sm text-gray-700">Based on three expenses of similar amounts.</p>
                                <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-600" aria-label="Matched expenses">
                                    {occurrences.map(({ date, amount: paid }) => (
                                        <li key={date}>{formatDate(date)} · {formatINR(paid)}</li>
                                    ))}
                                </ul>
                                <button type="button" disabled={Boolean(pending)} aria-label={`Confirm recurring expense ${title}`}
                                    onClick={() => apply(patternKey, () => api.post('/recurring', { patternKey }), 'Reminder scheduled')}
                                    className={`${buttonClass} bg-primary text-white hover:bg-primary-hover`}>
                                    {pending === patternKey ? 'Confirming…' : 'Confirm reminder'}
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
                {schedules.length > 0 && (
                    <div className="space-y-2">
                        <h3 className="text-sm font-semibold text-gray-900">Confirmed reminders</h3>
                        <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
                            {schedules.map(({ id, title, amount, frequency, nextDueDate, active }) => (
                                <li key={id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                                    <div className="min-w-0">
                                        <p className="break-words text-sm font-semibold text-gray-900">{title} · {formatINR(amount)}</p>
                                        <p className="text-xs capitalize text-gray-600">
                                            {frequency} · {active ? `Next due ${formatDate(nextDueDate)}` : 'Reminders stopped'}
                                        </p>
                                    </div>
                                    {active && (
                                        <button type="button" disabled={Boolean(pending)} aria-label={`Stop reminders for ${title}`}
                                            onClick={() => apply(id, () => api.patch(`/recurring/${id}/stop`), 'Reminders stopped')}
                                            className={`${buttonClass} text-gray-600 hover:bg-gray-100`}>
                                            {pending === id ? 'Stopping…' : 'Stop reminders'}
                                        </button>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
                {!schedules.length && !suggestions.length && <p className="text-sm text-gray-600">No recurring expenses detected yet.</p>}
            </ReportState>
        </section>
    );
}
