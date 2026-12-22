import { useId, useState } from 'react';
import { X } from 'lucide-react';
import api, { getApiErrorMessage } from '../../services/api';
import { formatINR } from '../../utils/money';
import Modal from '../Modal';

const MAX_BYTES = 1_000_000;
const STATUS_LABEL = { ready: 'Ready', invalid: 'Invalid', duplicate: 'Likely duplicate' };
const secondaryButton = 'rounded-lg border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50';

function Preview({ rows, summary }) {
    return (
        <div className="space-y-3">
            <p role="status" className="text-sm font-semibold text-gray-700">
                {summary.ready} ready · {summary.invalid} invalid · {summary.duplicates} likely {summary.duplicates === 1 ? 'duplicate' : 'duplicates'}
            </p>
            <div role="region" aria-label="Scrollable CSV preview" tabIndex={0}
                className="max-h-56 max-w-full overflow-auto overscroll-contain rounded-lg border border-gray-200 focus-visible:outline-primary sm:max-h-72">
                <table aria-label="CSV preview" className="w-full min-w-[36rem] text-left text-sm text-gray-700">
                    <thead className="sticky top-0 bg-gray-50 text-gray-800">
                        <tr>
                            {['Line', 'Title', 'Date', 'Category', 'Amount', 'Result'].map((heading) => (
                                <th key={heading} scope="col" className="px-3 py-2">{heading}</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {rows.map((row) => (
                            <tr key={row.row}>
                                <td className="px-3 py-2 text-gray-500">{row.row}</td>
                                <td className="min-w-32 break-words px-3 py-2 font-medium">{row.title || '—'}</td>
                                <td className="whitespace-nowrap px-3 py-2">{row.date || '—'}</td>
                                <td className="min-w-24 break-words px-3 py-2">
                                    {row.category || '—'}
                                    {row.type && <span className="block text-xs text-gray-500">{row.type}</span>}
                                </td>
                                <td className="whitespace-nowrap px-3 py-2">
                                    {row.amountPaise === undefined ? row.amountText || '—' : formatINR(row.amountPaise)}
                                </td>
                                <td className="min-w-40 px-3 py-2">
                                    <span className={row.status === 'invalid' ? 'font-semibold text-red-700' : 'font-semibold'}>
                                        {STATUS_LABEL[row.status]}
                                    </span>
                                    {row.message && <p className="text-xs text-gray-600">{row.message}</p>}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

export default function TransactionCsvImport({ onClose, onImported }) {
    const headingId = useId();
    const [file, setFile] = useState(null);
    const [preview, setPreview] = useState(null);
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');

    function selectFile(event) {
        const selected = event.target.files[0];
        setFile(null);
        setPreview(null);
        setError('');
        if (!selected) return;
        if (!/\.csv$/i.test(selected.name) || !selected.size || selected.size > MAX_BYTES) {
            event.target.value = '';
            setError('Choose a nonempty .csv file that is 1 MB or smaller.');
            return;
        }
        setFile(selected);
    }

    async function requestImport(confirm) {
        if (!file || busy || (confirm && !preview?.previewToken)) return;
        setBusy(confirm ? 'save' : 'preview');
        setError('');
        try {
            const { data } = await api.post('/transactions/import', file, {
                params: confirm ? { confirm: true } : undefined,
                headers: {
                    'Content-Type': 'text/csv',
                    ...(confirm ? { 'X-Import-Preview': preview.previewToken } : {}),
                },
            });
            if (confirm) onImported(data);
            else setPreview(data);
        } catch (requestError) {
            const updated = requestError.response?.data;
            if (requestError.response?.status === 409 && Array.isArray(updated?.rows)) setPreview(updated);
            else if (!confirm || requestError.response?.status === 400) setPreview(null);
            setError(getApiErrorMessage(requestError, 'Could not process the CSV. Try again.'));
        } finally {
            setBusy('');
        }
    }

    return (
        <Modal labelledBy={headingId} onDismiss={onClose} busy={Boolean(busy)} className="max-w-5xl p-4 sm:p-6">
            <div className="mb-3 flex items-center justify-between gap-2">
                <h2 id={headingId} className="text-xl font-bold text-gray-900">Import transactions</h2>
                <button type="button" disabled={Boolean(busy)} onClick={onClose} aria-label="Close CSV import"
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-gray-500 hover:bg-gray-100 disabled:opacity-50">
                    <X aria-hidden="true" className="h-5 w-5" />
                </button>
            </div>
            <p className="text-sm text-gray-600">Upload a UTF-8 CSV up to 1 MB and 1,000 rows. Enter rupee amounts with up to two decimal places.</p>
            <a href="/transactions-import-sample.csv" download className="mt-2 inline-block text-sm font-semibold text-primary hover:underline">
                Download sample CSV
            </a>
            <div className="my-4 flex flex-wrap items-end gap-3">
                <label className="block w-full min-w-0 space-y-1 text-sm font-medium text-gray-700 sm:w-auto">
                    <span>CSV file</span>
                    <input type="file" accept=".csv,text/csv" disabled={Boolean(busy)} onChange={selectFile}
                        className="block w-full max-w-xs rounded-lg border border-gray-200 bg-gray-50 p-2 text-sm" />
                </label>
                <button type="button" disabled={!file || Boolean(busy)} onClick={() => requestImport(false)} className={secondaryButton}>
                    {busy === 'preview' ? 'Loading preview...' : 'Preview CSV'}
                </button>
            </div>
            {error && <p role="alert" className="mb-4 text-sm text-red-700">{error}</p>}
            {preview && (
                <>
                    <Preview {...preview} />
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                        <p className="text-sm text-gray-600">Invalid rows and likely duplicates will be skipped.</p>
                        <button type="button" disabled={!preview.previewToken || Boolean(busy)} onClick={() => requestImport(true)}
                            className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-50">
                            {busy === 'save' ? 'Importing...' : `Import ${preview.summary.ready} ${preview.summary.ready === 1 ? 'transaction' : 'transactions'}`}
                        </button>
                    </div>
                </>
            )}
        </Modal>
    );
}
