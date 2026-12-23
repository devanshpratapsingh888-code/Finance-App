import { useId, useState } from 'react';
import { X } from 'lucide-react';
import { getApiErrorMessage } from '../../services/api';
import { paiseToRupeeInput, rupeesToPaise } from '../../utils/money';
import Modal from '../Modal';

const inputClass = 'w-full min-w-0 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary/20';

function initialFields(budget) {
    if (budget) {
        return {
            categoryId: budget.categoryId,
            amount: paiseToRupeeInput(budget.amount),
            period: budget.period,
            startDate: budget.startDate.slice(0, 10),
            endDate: budget.endDate.slice(0, 10),
        };
    }
    const today = new Date().toISOString();
    return { categoryId: '', amount: '', period: 'monthly', startDate: today.slice(0, 7) + '-01', endDate: today.slice(0, 4) + '-12-31' };
}

export default function BudgetForm({ budget, suggestion, categories, onSave, onClose }) {
    const headingId = useId();
    const [fields, setFields] = useState(() => initialFields(budget ?? suggestion));
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    function bind(name) {
        return {
            value: fields[name], className: inputClass,
            onChange: (event) => setFields((current) => ({ ...current, [name]: event.target.value })),
        };
    }

    async function submit(event) {
        event.preventDefault();
        const amount = rupeesToPaise(fields.amount);
        if (!amount || amount < 1) {
            setError('Enter a positive amount with up to two decimal places.');
            return;
        }
        if (fields.startDate > fields.endDate) {
            setError('The start date must be on or before the end date.');
            return;
        }
        setError('');
        setSaving(true);
        try {
            await onSave({ ...fields, amount });
        } catch (requestError) {
            setError(getApiErrorMessage(requestError, 'Could not save the budget. Please try again.'));
        } finally {
            setSaving(false);
        }
    }

    return (
        <Modal labelledBy={headingId} onDismiss={onClose} busy={saving} className="max-w-lg p-4 sm:p-6">
            <div className="mb-5 flex items-center justify-between gap-2">
                <h2 id={headingId} className="text-xl font-bold text-gray-900">
                    {budget ? 'Edit budget' : suggestion ? 'Edit suggested budget' : 'Add budget'}
                </h2>
                <button type="button" aria-label="Close budget form" onClick={onClose} disabled={saving}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-gray-500 hover:bg-gray-100 disabled:opacity-50">
                    <X aria-hidden="true" className="h-5 w-5" />
                </button>
            </div>
            <form onSubmit={submit} aria-busy={saving} className="space-y-5">
                <fieldset disabled={saving} className="grid min-w-0 gap-4 sm:grid-cols-2">
                    <label className="space-y-1 text-sm font-semibold text-gray-700">
                        <span className="block">Expense category</span>
                        <select {...bind('categoryId')} required autoFocus>
                            <option value="" disabled>Choose a category</option>
                            {categories.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                        </select>
                    </label>
                    <label className="space-y-1 text-sm font-semibold text-gray-700">
                        <span className="block">Amount per period (₹)</span>
                        <input {...bind('amount')} inputMode="decimal" required />
                    </label>
                    <label className="space-y-1 text-sm font-semibold text-gray-700 sm:col-span-2">
                        <span className="block">Repeat</span>
                        <select {...bind('period')}>
                            <option value="weekly">Weekly (Monday–Sunday)</option>
                            <option value="monthly">Monthly</option>
                            <option value="yearly">Yearly</option>
                        </select>
                    </label>
                    <label className="space-y-1 text-sm font-semibold text-gray-700">
                        <span className="block">Start date</span>
                        <input {...bind('startDate')} type="date" required />
                    </label>
                    <label className="space-y-1 text-sm font-semibold text-gray-700">
                        <span className="block">End date</span>
                        <input {...bind('endDate')} type="date" required />
                    </label>
                </fieldset>
                <p className="text-xs text-gray-500">The budget repeats in UTC through the end date, including that day.</p>
                {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
                <div className="flex flex-wrap justify-end gap-3">
                    <button type="button" onClick={onClose} disabled={saving}
                        className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 disabled:opacity-50">Cancel</button>
                    <button type="submit" disabled={saving || !categories.length}
                        className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-50">
                        {saving ? 'Saving...' : budget ? 'Save changes' : 'Add budget'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
