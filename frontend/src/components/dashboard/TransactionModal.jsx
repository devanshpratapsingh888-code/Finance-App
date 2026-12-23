import { useId, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Calendar, Download, Tag, Wallet, X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { getApiErrorMessage } from '../../services/api';
import { formatINR, formatTransactionAmount } from '../../utils/money';
import Modal from '../Modal';

export default function TransactionModal({ onClose, onEdit, onDelete, onReviewSpending, data }) {
    const headingId = useId();
    const [confirming, setConfirming] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [error, setError] = useState('');
    const [reviewing, setReviewing] = useState(false);
    const [reviewError, setReviewError] = useState('');
    const flag = data.unusualSpending;
    const isIncome = data.type === 'income';
    const DirectionIcon = isIncome ? ArrowDownLeft : ArrowUpRight;
    const amount = formatTransactionAmount(data.amountPaise, data.type);

    function downloadReceipt() {
        const fields = [
            'Transaction receipt',
            'Transaction ID: ' + data.id,
            'Title: ' + data.title,
            'Date: ' + data.date,
            'Category: ' + data.category,
            'Type: ' + data.type,
            ...(data.paymentMethod ? ['Payment method: ' + data.paymentMethod] : []),
            ...(data.description ? ['Description: ' + data.description] : []),
            'Amount: ' + amount,
        ];
        const url = URL.createObjectURL(new Blob([fields.join('\n')], { type: 'text/plain;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'receipt_' + data.id + '.txt';
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 0);
    }

    async function confirmDelete() {
        setError('');
        setDeleting(true);
        try {
            await onDelete();
        } catch (requestError) {
            setError(getApiErrorMessage(requestError, 'Could not delete this transaction. Please try again.'));
        } finally {
            setDeleting(false);
        }
    }

    function closeConfirmation() {
        setError('');
        setConfirming(false);
    }

    async function review(action) {
        setReviewError('');
        setReviewing(true);
        try {
            await onReviewSpending(action);
        } catch (requestError) {
            setReviewError(getApiErrorMessage(requestError, 'Could not save your unusual spending review.'));
        } finally {
            setReviewing(false);
        }
    }

    return (
        <Modal labelledBy={headingId} onDismiss={confirming ? closeConfirmation : onClose} busy={deleting || reviewing} className="max-w-sm">
            <div className="relative bg-gray-50 px-4 py-6 text-center sm:px-6">
                <button type="button" onClick={onClose} aria-label="Close transaction details" autoFocus disabled={deleting || reviewing}
                    className="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-full text-gray-500 transition-colors hover:bg-gray-200 hover:text-gray-600 disabled:opacity-50">
                    <X className="h-5 w-5" />
                </button>
                <div className={cn('mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full shadow-sm',
                    isIncome ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600')}>
                    <DirectionIcon aria-hidden="true" className="h-8 w-8" />
                </div>
                <h2 id={headingId} className="break-words text-xl font-bold text-gray-900">{data.title}</h2>
                <p className={cn('mt-1 text-2xl font-bold', isIncome ? 'text-green-600' : 'text-gray-900')}>{amount}</p>
            </div>

            <div className="space-y-5 p-4 sm:p-6">
                <dl className="grid grid-cols-2 gap-4">
                    <div>
                        <dt className="mb-1 flex items-center gap-2 text-xs font-semibold text-gray-500"><Calendar className="h-3.5 w-3.5" /> Date</dt>
                        <dd className="text-sm font-medium text-gray-900">{data.date}</dd>
                    </div>
                    <div>
                        <dt className="mb-1 flex items-center gap-2 text-xs font-semibold text-gray-500"><Tag className="h-3.5 w-3.5" /> Category</dt>
                        <dd className="break-words text-sm font-medium text-gray-900">{data.category}</dd>
                    </div>
                    <div>
                        <dt className="mb-1 flex items-center gap-2 text-xs font-semibold text-gray-500"><Wallet className="h-3.5 w-3.5" /> Payment method</dt>
                        <dd className="break-words text-sm font-medium text-gray-900">{data.paymentMethod || '—'}</dd>
                    </div>
                    <div>
                        <dt className="mb-1 text-xs font-semibold text-gray-500">Type</dt>
                        <dd className="text-sm font-medium capitalize text-gray-900">{data.type}</dd>
                    </div>
                    {data.description && (
                        <div className="col-span-2">
                            <dt className="mb-1 text-xs font-semibold text-gray-500">Description</dt>
                            <dd className="whitespace-pre-wrap break-words text-sm text-gray-900">{data.description}</dd>
                        </div>
                    )}
                </dl>
                {flag?.active && !flag.dismissedAt && onReviewSpending && (
                    <section className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                        <h3 className="font-semibold">Unusual spending</h3>
                        <p>This expense exceeded 2.5 times the category median of about {formatINR(flag.medianPaise)}, based on {flag.earlierExpenseCount} earlier expenses.</p>
                        <div className="flex flex-wrap items-center gap-2" aria-label="Was this flag useful?" role="group">
                            {['useful', 'not_useful'].map((action) => (
                                <button key={action} type="button" onClick={() => review(action)} disabled={reviewing || deleting || confirming}
                                    aria-pressed={flag.feedback === action}
                                    className={cn('rounded-md border px-2 py-1 text-xs font-semibold disabled:opacity-50',
                                        flag.feedback === action ? 'border-primary bg-primary/10' : 'border-amber-300 bg-white')}>
                                    {action === 'useful' ? 'Useful' : 'Not useful'}
                                </button>
                            ))}
                            <button type="button" onClick={() => review('dismiss')} disabled={reviewing || deleting || confirming}
                                className="rounded-md px-2 py-1 text-xs font-semibold underline disabled:opacity-50">Dismiss flag</button>
                        </div>
                        {reviewError && <p role="alert" className="text-red-700">{reviewError}</p>}
                    </section>
                )}
                <details className="text-xs text-text-secondary">
                    <summary className="min-h-9 cursor-pointer rounded py-2 text-sm font-medium">Transaction ID</summary>
                    <p className="break-all rounded-lg bg-[#f1f5ef] p-3 font-mono">{data.id}</p>
                </details>
            </div>

            <div className="space-y-3 bg-gray-50 p-4 sm:px-6">
                {confirming ? (
                    <>
                        <p className="text-sm text-gray-700">Delete this transaction? This cannot be undone.</p>
                        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
                        <div className="flex flex-wrap justify-end gap-3">
                            <button type="button" autoFocus onClick={closeConfirmation} disabled={deleting}
                                className="ui-button ui-secondary">
                                Cancel
                            </button>
                            <button type="button" onClick={confirmDelete} disabled={deleting}
                                className="ui-button bg-red-700 text-white hover:bg-red-800">
                                {deleting ? 'Deleting...' : 'Confirm delete'}
                            </button>
                        </div>
                    </>
                ) : (
                    <div className="flex flex-wrap items-center justify-end gap-2">
                        {onDelete && <button type="button" onClick={() => setConfirming(true)} disabled={reviewing}
                            className="ui-button mr-auto px-3 text-red-700 hover:bg-red-50">Delete</button>}
                        <button type="button" onClick={downloadReceipt}
                            className="ui-button ui-secondary px-3">
                            <Download aria-hidden="true" className="h-4 w-4" /> Download receipt
                        </button>
                        {onEdit && <button type="button" onClick={onEdit} disabled={reviewing} className="ui-button ui-primary">Edit</button>}
                    </div>
                )}
            </div>
        </Modal>
    );
}
