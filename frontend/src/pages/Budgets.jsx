import { useId, useState } from 'react';
import { ChartPie, Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import MainLayout from '../layout/MainLayout';
import Modal from '../components/Modal';
import { ReportState } from '../components/dashboard/ReportPanel';
import BudgetForm from '../components/budgets/BudgetForm';
import BudgetSuggestions from '../components/budgets/BudgetSuggestions';
import { useReport } from '../hooks/useReport';
import { cn } from '../lib/utils';
import api, { getApiErrorMessage } from '../services/api';
import { formatINR } from '../utils/money';

const dates = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const actionClass = 'rounded-lg px-3 py-2 text-sm font-semibold transition-colors disabled:opacity-50';

function formatWindow(start, end) {
    return dates.formatRange(new Date(start), new Date(end));
}

function BudgetCard({ budget, onEdit, onDelete, canEdit }) {
    const { amount, spent, remaining, percentage } = budget;
    const tone = percentage >= 100 ? { fill: 'bg-red-600', text: 'text-red-700' }
        : percentage >= 80 ? { fill: 'bg-amber-500', text: 'text-amber-700' }
            : { fill: 'bg-primary', text: 'text-primary' };
    const width = Math.min(percentage, 100);
    const percentLabel = `${Math.floor(percentage)}%`;

    return (
        <section className="flex min-w-0 flex-col rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-100">
            <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                        <ChartPie aria-hidden="true" className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                        <h2 className="truncate text-lg font-bold text-gray-900">{budget.categoryName}</h2>
                        <p className="text-xs capitalize text-gray-500">{budget.period} · {budget.status}</p>
                    </div>
                </div>
                <span className={cn('shrink-0 text-sm font-bold tabular-nums', tone.text)}>{percentLabel}</span>
            </div>

            <div className="mt-5 text-sm">
                <div className="mb-2 flex flex-wrap justify-between gap-1 text-gray-500">
                    <span><span className="font-semibold text-gray-900">{formatINR(spent)}</span> spent</span>
                    <span>{formatINR(amount)} limit</span>
                </div>
                <div role="progressbar" aria-label={`${budget.categoryName} budget usage`} aria-valuemin={0} aria-valuemax={100}
                    aria-valuenow={width} aria-valuetext={`${percentLabel} of budget spent`}
                    className="h-2.5 overflow-hidden rounded-full bg-gray-100">
                    <div className={cn('h-full rounded-full', tone.fill)} style={{ width: `${width}%` }} />
                </div>
                <p className={cn('mt-2 font-semibold', remaining < 0 ? 'text-red-700' : 'text-gray-600')}>
                    {formatINR(Math.abs(remaining))} {remaining < 0 ? 'over budget' : 'remaining'}
                </p>
            </div>

            <dl className="mt-5 grid gap-2 border-t border-gray-100 pt-4 text-xs text-gray-500">
                <div className="flex flex-wrap justify-between gap-1">
                    <dt>Spending window</dt><dd className="font-medium text-gray-700">{formatWindow(budget.periodStart, budget.periodEnd)}</dd>
                </div>
                <div className="flex flex-wrap justify-between gap-1">
                    <dt>Schedule</dt><dd className="font-medium text-gray-700">{formatWindow(budget.startDate, budget.endDate)}</dd>
                </div>
            </dl>

            <div className="mt-3 flex justify-end gap-2">
                <button type="button" disabled={!canEdit} onClick={onEdit} aria-label={`Edit ${budget.categoryName} budget`}
                    className={cn(actionClass, 'text-primary hover:bg-primary/10')}>Edit</button>
                <button type="button" onClick={onDelete} aria-label={`Delete ${budget.categoryName} budget`}
                    className={cn(actionClass, 'text-red-600 hover:bg-red-50')}>Delete</button>
            </div>
        </section>
    );
}

function DeleteBudgetDialog({ budget, onDelete, onClose }) {
    const headingId = useId();
    const [deleting, setDeleting] = useState(false);
    const [error, setError] = useState('');

    async function confirm() {
        setDeleting(true);
        setError('');
        try {
            await onDelete();
        } catch (requestError) {
            setError(getApiErrorMessage(requestError, 'Could not delete the budget. Please try again.'));
        } finally {
            setDeleting(false);
        }
    }

    return (
        <Modal role="alertdialog" labelledBy={headingId} onDismiss={onClose} busy={deleting} className="max-w-sm p-4 sm:p-6">
            <h2 id={headingId} className="text-xl font-bold text-gray-900">Delete budget?</h2>
            <p className="mt-2 break-words text-sm text-gray-600">Remove the {budget.categoryName} budget. Its transactions will stay in your account.</p>
            {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
            <div className="mt-5 flex flex-wrap justify-end gap-3">
                <button type="button" onClick={onClose} disabled={deleting} autoFocus
                    className={cn(actionClass, 'border border-gray-200 text-gray-700')}>Cancel</button>
                <button type="button" onClick={confirm} disabled={deleting}
                    className={cn(actionClass, 'bg-red-600 text-white hover:bg-red-700')}>{deleting ? 'Deleting...' : 'Confirm delete'}</button>
            </div>
        </Modal>
    );
}

export default function Budgets() {
    const report = useReport('/budgets');
    const suggestions = useReport('/budgets/suggestions');
    const categoryReport = useReport('/categories');
    const [form, setForm] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const categories = (categoryReport.data?.categories ?? []).filter(({ type }) => type === 'expense');
    const budgets = report.data?.budgets ?? [];

    async function saveBudget(fields) {
        if (form.budget) await api.put('/budgets/' + form.budget.id, fields);
        else await api.post('/budgets', fields);
        toast.success(form.budget ? 'Budget updated' : 'Budget added');
        setForm(null);
        report.retry();
        suggestions.retry();
    }

    async function acceptSuggestion(fields) {
        await api.post('/budgets', fields);
        toast.success('Budget added');
        report.retry();
        suggestions.retry();
    }

    async function dismissSuggestion(categoryId, month) {
        await api.post('/budgets/suggestions/' + categoryId + '/dismiss', { month });
        suggestions.retry();
    }

    async function deleteBudget() {
        await api.delete('/budgets/' + deleting.id);
        toast.success('Budget deleted');
        setDeleting(null);
        report.retry();
        suggestions.retry();
    }

    return (
        <MainLayout title="Budgets">
            <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm text-gray-600">Set recurring limits for your expense categories.</p>
                    <button type="button" onClick={() => setForm({ budget: null })} disabled={!categories.length}
                        className={cn(actionClass, 'flex items-center gap-2 bg-primary text-white hover:bg-primary-hover')}>
                        <Plus aria-hidden="true" className="h-4 w-4" /> Add budget
                    </button>
                </div>
                {(categoryReport.loading || categoryReport.error) && <ReportState report={categoryReport} loadingText="Loading categories..." />}
                {!categoryReport.loading && !categoryReport.error && !categories.length && (
                    <p role="status" className="text-sm text-gray-500">An expense category is needed to add a budget.</p>
                )}
                <BudgetSuggestions report={suggestions} canEdit={Boolean(categories.length)} onAccept={acceptSuggestion}
                    onEdit={(suggestion) => setForm({ suggestion })} onDismiss={dismissSuggestion} />
                <ReportState report={report} loadingText="Loading budgets...">
                    {budgets.length ? (
                        <div className="grid gap-5 xl:grid-cols-2">
                            {budgets.map((budget) => <BudgetCard key={budget.id} budget={budget} canEdit={Boolean(categories.length)}
                                onEdit={() => setForm({ budget })} onDelete={() => setDeleting(budget)} />)}
                        </div>
                    ) : <p className="rounded-xl border border-dashed border-gray-200 bg-white p-10 text-center text-sm text-gray-500">No budgets yet.</p>}
                </ReportState>
            </div>

            {form && <BudgetForm budget={form.budget} suggestion={form.suggestion} categories={categories}
                onClose={() => setForm(null)} onSave={saveBudget} />}
            {deleting && <DeleteBudgetDialog budget={deleting} onClose={() => setDeleting(null)} onDelete={deleteBudget} />}
        </MainLayout>
    );
}
