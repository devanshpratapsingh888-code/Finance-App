import { useId, useState } from 'react';
import api, { getApiErrorMessage } from '../../services/api';
import Modal from '../Modal';

const allowed = ['image/jpeg', 'image/png', 'image/webp'];
const maxBytes = 5 * 1024 * 1024;

export default function ReceiptUpload({ onClose, onPreview }) {
    const titleId = useId();
    const fileId = useId();
    const [file, setFile] = useState(null);
    const [scanning, setScanning] = useState(false);
    const [error, setError] = useState('');

    async function scan(event) {
        event.preventDefault();
        if (scanning || !file) return;
        if (!allowed.includes(file.type) || !file.size || file.size > maxBytes) {
            setError('Choose a JPEG, PNG, or WebP image up to 5 MB.');
            return;
        }
        setError('');
        setScanning(true);
        try {
            const { data } = await api.post('/receipts/preview', file, {
                headers: { 'Content-Type': file.type }, timeout: 35_000,
            });
            onPreview({ ...data, file });
        } catch (requestError) {
            setError(getApiErrorMessage(requestError, 'Could not scan the receipt. Try again.'));
        } finally {
            setScanning(false);
        }
    }

    return (
        <Modal labelledBy={titleId} onDismiss={onClose} busy={scanning} className="w-full max-w-md p-5 sm:p-6">
            <h2 id={titleId} className="text-xl font-bold text-gray-900">Upload receipt</h2>
            <p className="mt-2 text-sm text-gray-600">JPEG, PNG, or WebP up to 5 MB. Google Cloud Vision reads the image so you can review the expense before saving.</p>
            <form onSubmit={scan} className="mt-4 space-y-4" aria-busy={scanning}>
                <div className="space-y-2">
                    <label htmlFor={fileId} className="block text-sm font-semibold text-gray-800">Receipt image</label>
                    <input id={fileId} type="file" accept={allowed.join(',')} disabled={scanning} required autoFocus
                        onChange={(event) => { setFile(event.target.files?.[0] ?? null); setError(''); }}
                        className="block w-full min-w-0 rounded-lg border border-gray-200 p-2 text-sm" />
                </div>
                {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
                <div className="flex flex-wrap justify-end gap-2">
                    <button type="button" disabled={scanning} onClick={onClose}
                        className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 disabled:opacity-50">Cancel</button>
                    <button type="submit" disabled={!file || scanning}
                        className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-50">
                        {scanning ? 'Scanning…' : 'Scan receipt'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
