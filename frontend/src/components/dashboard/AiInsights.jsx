import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useReport } from '../../hooks/useReport';
import api, { getApiErrorMessage } from '../../services/api';
import { formatINR } from '../../utils/money';
import { formatReportMonth } from '../../utils/reporting';
import { ReportState } from './ReportPanel';

function SavedSummaries() {
    const { currentUser } = useAuth();
    const report = useReport('/ai/monthly-summaries');
    const summaries = report.data?.summaries ?? [];
    return (
        <div className="space-y-3 border-t border-gray-100 pt-4">
            <h3 className="text-sm font-semibold text-gray-900">Saved monthly summaries</h3>
            <ReportState report={report} loadingText="Loading saved summaries…">
                {summaries.length ? (
                    <ul className="space-y-2">
                        {summaries.map(({ month, summary, incomePaise, expensePaise, netPaise }) => (
                            <li key={month} className="min-w-0 rounded-lg border border-gray-200 p-3 text-sm">
                                <details>
                                    <summary className="cursor-pointer font-semibold text-primary">{formatReportMonth(month)}</summary>
                                    <p className="mt-2 whitespace-pre-wrap break-words text-gray-700">{summary}</p>
                                    <dl className="mt-3 grid gap-2 sm:grid-cols-3">
                                        {[
                                            ['Recorded income', incomePaise], ['Recorded spending', expensePaise], ['Net cash flow', netPaise],
                                        ].map(([label, amount]) => (
                                            <div key={label} className="min-w-0 rounded-lg bg-gray-50 p-2">
                                                <dt className="text-xs text-gray-600">{label}</dt>
                                                <dd className="break-words font-semibold tabular-nums">{formatINR(amount)}</dd>
                                            </div>
                                        ))}
                                    </dl>
                                </details>
                            </li>
                        ))}
                    </ul>
                ) : currentUser.monthlySummaryConsent ? (
                    <p className="text-sm text-gray-600">Your first summary will appear after the scheduled job runs.</p>
                ) : (
                    <Link to="/settings" className="text-sm font-semibold text-primary underline underline-offset-2">
                        Enable automatic monthly summaries in Settings
                    </Link>
                )}
            </ReportState>
        </div>
    );
}

export default function AiInsights({ consent }) {
    const [result, setResult] = useState(null);
    const [error, setError] = useState('');
    const [pending, setPending] = useState(false);

    async function generate() {
        setPending(true);
        setError('');
        setResult(null);
        try {
            const { data } = await api.post('/ai/monthly-summary', null, { timeout: 18_000 });
            setResult(data);
        } catch (requestError) {
            setError(getApiErrorMessage(requestError, 'Could not load an AI summary. Try again later.'));
        } finally {
            setPending(false);
        }
    }

    return (
        <section className="space-y-3 rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-100" aria-busy={pending}>
            <h2 className="text-lg font-bold text-gray-900">AI spending summary</h2>
            <p className="text-sm text-gray-600">Summarize your recorded income and expenses for the current month.</p>
            {consent ? (
                <>
                    <button type="button" onClick={generate} disabled={pending}
                        className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-50">
                        {pending ? 'Generating…' : 'Generate summary'}
                    </button>
                    {error && <p role="alert" className="break-words text-sm text-red-700">{error}</p>}
                    {result && (
                        <p role="status" className="whitespace-pre-line break-words text-sm text-gray-700">
                            {result.summary ?? `Add a transaction for ${formatReportMonth(result.month)} to generate a summary.`}
                        </p>
                    )}
                </>
            ) : (
                <Link to="/settings" className="inline-block text-sm font-semibold text-primary underline underline-offset-2">
                    Enable AI summaries in Settings
                </Link>
            )}
            <SavedSummaries />
        </section>
    );
}
