import { useId, useState } from 'react';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { getApiErrorMessage } from '../../services/api';
import { formatINR, paiseToRupeeInput, rupeesToPaise } from '../../utils/money';
import { formatGoalDeadline, goalColors } from '../../utils/goals';
import GoalProgress from './GoalProgress';
import Modal from '../Modal';

const headings = {
    create: 'Create New Goal',
    details: 'Goal Details',
    edit: 'Edit Goal',
    add: 'Add Funds',
    delete: 'Delete Goal?',
};
const actions = { create: 'Create Goal', edit: 'Save Changes', add: 'Confirm Contribution', delete: 'Delete Goal' };
const inputClass = 'mt-1 block w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary';
const buttonClass = 'rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-50';

function GoalOverview({ goal }) {
    return (
        <div className="rounded-xl border border-gray-100 bg-gray-50 p-4">
            <h3 className="break-words text-lg font-bold text-gray-900">{goal.title}</h3>
            {goal.deadline && <p className="mt-1 text-sm text-gray-500">Due {formatGoalDeadline(goal.deadline)}</p>}
            <GoalProgress goal={goal} className="mt-3" showPercentage />
            <p className="mt-2 text-sm text-gray-600">{formatINR(goal.currentAmount)} saved of {formatINR(goal.targetAmount)}</p>
            <p className="mt-1 text-sm text-gray-600">
                {goal.status === 'completed' ? 'Completed' : formatINR(goal.targetAmount - goal.currentAmount) + ' remaining'}
            </p>
        </div>
    );
}

export default function SavingsModal({ type, goal, onClose, onSave, onChangeMode }) {
    const headingId = useId();
    const [title, setTitle] = useState(goal?.title ?? '');
    const [amountInput, setAmountInput] = useState(() => type === 'edit' ? paiseToRupeeInput(goal.targetAmount) : '');
    const [deadline, setDeadline] = useState(goal?.deadline?.slice(0, 10) ?? '');
    const [color, setColor] = useState(goal?.color ?? 'green');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const editingFields = type === 'create' || type === 'edit';

    async function submit(event) {
        event.preventDefault();
        if (saving) return;
        setError('');

        let fields;
        if (type !== 'delete') {
            const amount = rupeesToPaise(amountInput);
            if (!amount) {
                setError('Enter a positive amount with up to two decimal places.');
                return;
            }
            if (editingFields && !title.trim()) {
                setError('Enter a goal name.');
                return;
            }
            fields = editingFields ? { title: title.trim(), targetAmount: amount, deadline: deadline || null, color } : { amount };
        }

        setSaving(true);
        try {
            await onSave(fields);
        } catch (requestError) {
            setError(getApiErrorMessage(requestError, 'Could not save your changes. Please try again.'));
        } finally {
            setSaving(false);
        }
    }

    return (
        <Modal labelledBy={headingId} onDismiss={onClose} busy={saving} className="max-w-md p-4 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
                <h2 id={headingId} className="text-lg font-bold text-gray-900">{headings[type]}</h2>
                <button type="button" aria-label="Close goal dialog" disabled={saving} onClick={onClose}
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-gray-500 hover:bg-gray-100 disabled:opacity-50">
                    <X aria-hidden="true" className="h-5 w-5" />
                </button>
            </div>

            {(type === 'details' || type === 'add') && <GoalOverview goal={goal} />}

            {type === 'details' ? (
                <div className="mt-5 flex flex-wrap justify-between gap-3">
                    <button type="button" onClick={() => onChangeMode('delete')}
                        className={cn(buttonClass, 'text-red-600 hover:bg-red-50')}>Delete Goal</button>
                    <button type="button" onClick={() => onChangeMode('edit')}
                        className={cn(buttonClass, 'bg-primary text-white hover:bg-primary-hover')}>Edit Goal</button>
                </div>
            ) : (
                <form onSubmit={submit} aria-busy={saving} className={cn('space-y-4', type === 'add' && 'mt-4')}>
                    <fieldset disabled={saving} className="space-y-4">
                        {editingFields && (
                            <label className="block text-sm font-medium text-gray-700">
                                Goal Name
                                <input autoFocus required maxLength={100} value={title}
                                    onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Emergency fund" className={inputClass} />
                            </label>
                        )}

                        {type !== 'delete' && (
                            <label className="block text-sm font-medium text-gray-700">
                                {editingFields ? 'Target Amount (₹)' : 'Amount to Add (₹)'}
                                <input autoFocus={type === 'add'} required inputMode="decimal" value={amountInput}
                                    onChange={(event) => setAmountInput(event.target.value)} className={inputClass} />
                            </label>
                        )}

                        {editingFields && (
                            <>
                                <label className="block text-sm font-medium text-gray-700">
                                    Deadline (optional)
                                    <input type="date" value={deadline} onChange={(event) => setDeadline(event.target.value)} className={inputClass} />
                                </label>
                                <div role="group" aria-label="Goal color" className="space-y-2">
                                    <p className="text-sm font-medium text-gray-700">Color</p>
                                    <div className="flex flex-wrap gap-3">
                                        {Object.entries(goalColors).map(([value, { name, fill }]) => (
                                            <button key={value} type="button" aria-label={name} title={name}
                                                aria-pressed={color === value} onClick={() => setColor(value)}
                                                className={cn('h-8 w-8 rounded-full', fill, color === value && 'ring-2 ring-gray-500 ring-offset-2')} />
                                        ))}
                                    </div>
                                </div>
                            </>
                        )}

                        {type === 'delete' && (
                            <p className="break-words text-sm text-gray-600">
                                Delete {goal.title} and remove its {formatINR(goal.currentAmount)} from your savings total?
                            </p>
                        )}
                    </fieldset>

                    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
                    <div className="flex flex-wrap justify-end gap-3">
                        <button type="button" autoFocus={type === 'delete'} disabled={saving}
                            onClick={type === 'delete' ? () => onChangeMode('details') : onClose}
                            className={cn(buttonClass, 'border border-gray-200 text-gray-700 hover:bg-gray-50')}>Cancel</button>
                        <button type="submit" disabled={saving} className={cn(buttonClass, 'text-white',
                            type === 'delete' ? 'bg-red-600 hover:bg-red-700' : 'bg-primary hover:bg-primary-hover')}>
                            {saving ? (type === 'delete' ? 'Deleting...' : 'Saving...') : actions[type]}
                        </button>
                    </div>
                </form>
            )}
        </Modal>
    );
}
