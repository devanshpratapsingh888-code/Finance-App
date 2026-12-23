import { useState } from 'react';
import { Link } from 'react-router-dom';
import api, { getApiErrorMessage } from '../../services/api';
import { formatReportMonth } from '../../utils/reporting';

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
        </section>
    );
}
