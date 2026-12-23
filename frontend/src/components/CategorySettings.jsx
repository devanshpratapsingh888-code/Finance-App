import { useId, useState } from 'react';
import { Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import { useReport } from '../hooks/useReport';
import api, { getApiErrorMessage } from '../services/api';
import Modal from './Modal';
import { ReportState } from './dashboard/ReportPanel';

const inputClass = 'w-full min-w-0 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20';
const buttonClass = 'min-h-10 rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-60';
const editButton = `${buttonClass} bg-primary text-white hover:bg-primary-hover`;
const plainButton = `${buttonClass} border border-gray-200 text-gray-700 hover:bg-gray-50`;
const deleteButton = `${buttonClass} bg-red-600 text-white hover:bg-red-700`;
const blankCategory = { name: '', type: 'expense', color: '#64748b' };

export default function CategorySettings() {
    const report = useReport('/categories');
    const heading = useId();
    const [editor, setEditor] = useState(null);
    const [removal, setRemoval] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const categories = report.data?.categories ?? [];
    const customCategories = categories.filter((category) => !category.isDefault);

    function closeDialog() {
        setEditor(null);
        setRemoval(null);
        setError('');
    }

    async function save(event) {
        event.preventDefault();
        setBusy(true);
        setError('');
        try {
            const { id, name, type, color } = editor;
            const fields = { name: name.trim(), type, color };
            if (id) await api.put(`/categories/${id}`, fields);
            else await api.post('/categories', fields);
            toast.success(id ? 'Category updated.' : 'Category added.');
            closeDialog();
            report.retry();
        } catch (failure) {
            setError(getApiErrorMessage(failure, 'Could not save this category.'));
        } finally {
            setBusy(false);
        }
    }

    async function remove(event) {
        event.preventDefault();
        setBusy(true);
        setError('');
        try {
            const { category, destination } = removal;
            await api.delete(`/categories/${category.id}`, { data: destination ? { moveToCategoryId: destination } : {} });
            toast.success('Category deleted.');
            closeDialog();
            report.retry();
        } catch (failure) {
            const counts = failure.response?.data?.counts;
            if (counts) setRemoval((previous) => ({ ...previous, counts }));
            setError(getApiErrorMessage(failure, 'Could not delete this category.'));
        } finally {
            setBusy(false);
        }
    }

    return (
        <section aria-labelledby={`${heading}-section`} className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <h2 id={`${heading}-section`} className="text-lg font-bold text-gray-900">Custom categories</h2>
                    <p className="mt-1 text-sm text-gray-600">Manage categories for your transactions and budgets.</p>
                </div>
                <button type="button" className={`${editButton} inline-flex items-center gap-2`} onClick={() => setEditor(blankCategory)}
                    disabled={report.loading || Boolean(report.error)}>
                    <Plus aria-hidden="true" className="h-4 w-4" /> Add category
                </button>
            </div>
            <div className="mt-4">
                <ReportState report={report} loadingText="Loading categories…">
                    {!customCategories.length && <p className="text-sm text-gray-600">You have no custom categories.</p>}
                    <ul className="divide-y divide-gray-100">
                        {customCategories.map((category) => (
                            <li key={category.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                                <div className="min-w-0 break-words">
                                    <p className="text-sm font-semibold text-gray-900">{category.name}</p>
                                    <p className="text-xs capitalize text-gray-600">{category.type}</p>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <button type="button" className={plainButton} aria-label={`Edit ${category.name}`} onClick={() => setEditor(category)}>Edit</button>
                                    <button type="button" className={plainButton} aria-label={`Delete ${category.name}`}
                                        onClick={() => setRemoval({ category, destination: '', counts: null })}>Delete</button>
                                </div>
                            </li>
                        ))}
                    </ul>
                </ReportState>
            </div>
            {editor && (
                <Modal labelledBy={heading} onDismiss={closeDialog} busy={busy} className="w-full max-w-md p-5">
                    <h3 id={heading} className="text-lg font-bold text-gray-900">{editor.id ? 'Edit category' : 'Add category'}</h3>
                    <form className="mt-4 space-y-4" onSubmit={save}>
                        <fieldset className="min-w-0 space-y-4" disabled={busy}>
                            <label className="block space-y-1 text-sm font-medium">
                                <span>Name</span>
                                <input className={inputClass} value={editor.name} onChange={(event) => setEditor({ ...editor, name: event.target.value })}
                                    required maxLength={100} autoFocus />
                            </label>
                            <label className="block space-y-1 text-sm font-medium">
                                <span>Type</span>
                                <select className={inputClass} value={editor.type} onChange={(event) => setEditor({ ...editor, type: event.target.value })}>
                                    <option value="expense">Expense</option>
                                    <option value="income">Income</option>
                                </select>
                            </label>
                            <label className="flex items-center gap-3 text-sm font-medium">
                                <span>Color</span>
                                <input type="color" className="h-9 w-12 rounded border border-gray-200 bg-white p-1"
                                    value={/^#[\da-f]{6}$/i.test(editor.color) ? editor.color : blankCategory.color}
                                    onChange={(event) => setEditor({ ...editor, color: event.target.value })} />
                            </label>
                        </fieldset>
                        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
                        <div className="flex flex-wrap justify-end gap-2">
                            <button type="button" className={plainButton} onClick={closeDialog} disabled={busy}>Cancel</button>
                            <button type="submit" className={editButton} disabled={busy || !editor.name.trim()}>{busy ? 'Saving…' : 'Save category'}</button>
                        </div>
                    </form>
                </Modal>
            )}
            {removal && (
                <Modal labelledBy={heading} onDismiss={closeDialog} busy={busy} className="w-full max-w-md p-5">
                    <h3 id={heading} className="text-lg font-bold text-gray-900">Delete category?</h3>
                    <p className="mt-2 break-words text-sm text-gray-700">This will permanently delete “{removal.category.name}”.</p>
                    <form className="mt-4 space-y-4" onSubmit={remove}>
                        {removal.counts && (
                            <label className="block space-y-2 text-sm font-medium">
                                <span>Move {removal.counts.transactions} transactions and {removal.counts.budgets} budgets to:</span>
                                <select className={inputClass} value={removal.destination} required disabled={busy}
                                    onChange={(event) => setRemoval({ ...removal, destination: event.target.value })}>
                                    <option value="">Choose a category</option>
                                    {categories.filter((other) => other.id !== removal.category.id && other.type === removal.category.type)
                                        .map((other) => <option key={other.id} value={other.id}>{other.name}</option>)}
                                </select>
                            </label>
                        )}
                        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
                        <div className="flex flex-wrap justify-end gap-2">
                            <button type="button" className={plainButton} onClick={closeDialog} disabled={busy} autoFocus>Cancel</button>
                            <button type="submit" className={deleteButton} disabled={busy || Boolean(removal.counts && !removal.destination)}>
                                {busy ? 'Deleting…' : removal.counts ? 'Move and delete' : 'Delete category'}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}
        </section>
    );
}
