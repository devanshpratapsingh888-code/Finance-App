import { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Download, Filter, Plus, Receipt, Search, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import MainLayout from '../layout/MainLayout';
import { cn } from '../lib/utils';
import TransactionForm from '../components/dashboard/TransactionForm';
import TransactionModal from '../components/dashboard/TransactionModal';
import TransactionCsvImport from '../components/dashboard/TransactionCsvImport';
import ReceiptUpload from '../components/dashboard/ReceiptUpload';
import { useNotifications } from '../context/NotificationsContext';
import api, { getApiErrorMessage } from '../services/api';
import { formatTransactionAmount, transactionToTableRow } from '../utils/money';

const PAGE_SIZE = 10;
const INITIAL_QUERY = { type: '', categoryId: '', from: '', to: '', search: '', page: 1 };
const TYPES = [
    { value: '', label: 'All', active: 'bg-primary text-white' },
    { value: 'income', label: 'Income', active: 'bg-green-100 text-green-700' },
    { value: 'expense', label: 'Expense', active: 'bg-red-100 text-red-700' },
];
const filterInput = 'w-full min-w-0 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary/20';
const pageButton = 'rounded-md border border-gray-300 px-3 py-1 text-sm font-medium text-gray-500 hover:bg-gray-50 disabled:opacity-50';
const toolbarButton = 'flex items-center gap-2 rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50';

export default function Transactions() {
    const { refreshUnread } = useNotifications();
    const [query, setQuery] = useState(INITIAL_QUERY);
    const [searchDraft, setSearchDraft] = useState('');
    const [showFilters, setShowFilters] = useState(false);
    const [revision, setRevision] = useState(0);
    const [categoryRevision, setCategoryRevision] = useState(0);
    const [categoryResult, setCategoryResult] = useState({ revision: -1, categories: [], error: '' });
    const [list, setList] = useState({ key: '', revision: -1, items: [], total: 0, error: '' });
    const [selected, setSelected] = useState(null);
    const [form, setForm] = useState(null);
    const [showImport, setShowImport] = useState(false);
    const [showReceipt, setShowReceipt] = useState(false);
    const [exporting, setExporting] = useState(false);

    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
        if (value) params.set(key, value);
    }
    params.set('limit', PAGE_SIZE);
    const queryKey = params.toString();
    const invalidDates = Boolean(query.from && query.to && query.from > query.to);

    useEffect(() => {
        const search = searchDraft.trim();
        if (search === query.search) return;
        const timer = window.setTimeout(() => setQuery((current) => ({ ...current, search, page: 1 })), 300);
        return () => window.clearTimeout(timer);
    }, [searchDraft, query.search]);

    useEffect(() => {
        const controller = new AbortController();
        api.get('/categories', { signal: controller.signal }).then(({ data }) => {
            if (!controller.signal.aborted) setCategoryResult({ revision: categoryRevision, categories: data.categories, error: '' });
        }).catch((error) => {
            if (!controller.signal.aborted) {
                setCategoryResult({
                    revision: categoryRevision,
                    categories: [],
                    error: getApiErrorMessage(error, 'Could not load categories.'),
                });
            }
        });
        return () => controller.abort();
    }, [categoryRevision]);

    useEffect(() => {
        if (invalidDates) return;
        const controller = new AbortController();
        api.get('/transactions', { params: new URLSearchParams(queryKey), signal: controller.signal }).then(({ data }) => {
            if (controller.signal.aborted) return;

            const lastPage = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
            if (query.page > lastPage) {
                setQuery((current) => ({ ...current, page: lastPage }));
                return;
            }
            setList({ key: queryKey, revision, items: data.items, total: data.total, error: '' });
        }).catch((error) => {
            if (!controller.signal.aborted) {
                setList({
                    key: queryKey, revision, items: [], total: 0,
                    error: getApiErrorMessage(error, 'Could not load transactions.'),
                });
            }
        });
        return () => controller.abort();
    }, [invalidDates, queryKey, query.page, revision]);

    const loadingList = !invalidDates && (list.key !== queryKey || list.revision !== revision);
    const loadingCategories = categoryResult.revision !== categoryRevision;
    const categories = categoryResult.categories;
    const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
    const filterCategories = categories.filter((category) => !query.type || category.type === query.type);
    const toRow = (record) => transactionToTableRow(record, categoryNames.get(record.categoryId));
    const first = list.total ? (query.page - 1) * PAGE_SIZE + 1 : 0;
    const last = list.total ? first + list.items.length - 1 : 0;
    const error = invalidDates ? 'The start date must be on or before the end date.' : list.error;
    const categoryError = !loadingCategories && categoryResult.error;

    function changeFilters(values) {
        setQuery((current) => ({ ...current, ...values, page: 1 }));
    }

    function reloadTransactions() {
        setRevision((current) => current + 1);
    }

    async function exportCsv() {
        setExporting(true);
        const filters = new URLSearchParams(queryKey);
        filters.delete('page');
        filters.delete('limit');
        try {
            const { data } = await api.get('/transactions/export', { params: filters });
            const blob = new Blob([data], { type: 'text/csv;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = 'fintrack-transactions.csv';
            document.body.append(link);
            link.click();
            link.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (requestError) {
            toast.error(getApiErrorMessage(requestError, 'Could not export transactions.'));
        } finally {
            setExporting(false);
        }
    }

    async function saveTransaction(fields, allowDuplicate) {
        if (form.transaction) {
            await api.put('/transactions/' + form.transaction.id, fields);
        } else {
            if (form.receipt) {
                await api.post(`/receipts/${form.receipt.receiptId}/confirm`, { expense: fields, allowDuplicate }, { timeout: 35_000 });
            } else {
                await api.post('/transactions', fields);
            }
            setQuery((current) => ({ ...current, page: 1 }));
        }
        toast.success(form.transaction ? 'Transaction updated' : 'Transaction added');
        setForm(null);
        reloadTransactions();
        refreshUnread();
    }

    async function deleteTransaction() {
        await api.delete('/transactions/' + selected.id);
        setSelected(null);
        reloadTransactions();
        toast.success('Transaction deleted');
    }

    async function reviewUnusualSpending(action) {
        const { data } = await api.patch('/transactions/' + selected.id + '/unusual-spending', { action });
        setSelected(data.transaction);
        reloadTransactions();
    }

    return (
        <MainLayout title="Transactions">
            <div className="min-w-0 rounded-xl border border-gray-100 bg-white p-4 shadow-sm sm:p-6">
                <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
                    <div className="relative w-full min-w-0 sm:w-auto">
                        <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                        <input
                            type="search"
                            aria-label="Search transactions"
                            value={searchDraft}
                            onChange={(event) => setSearchDraft(event.target.value)}
                            placeholder="Search transaction..."
                            className="w-full rounded-lg bg-gray-50 py-2 pl-9 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 sm:w-64"
                        />
                    </div>

                    <div className="flex flex-wrap gap-2">
                        {TYPES.map(({ value, label, active }) => (
                            <button key={label} type="button" aria-pressed={query.type === value}
                                onClick={() => { if (query.type !== value) changeFilters({ type: value, categoryId: '' }); }}
                                className={cn('rounded-lg px-4 py-2 text-sm font-medium transition-colors', query.type === value ? active : 'bg-gray-50 text-gray-600 hover:bg-gray-100')}>
                                {label}
                            </button>
                        ))}
                        <button type="button" aria-expanded={showFilters} aria-controls="transaction-filters"
                            onClick={() => setShowFilters((visible) => !visible)}
                            className={toolbarButton}>
                            <Filter aria-hidden="true" className="h-4 w-4" />
                            Filter
                        </button>
                        <button type="button" onClick={exportCsv} className={toolbarButton}
                            disabled={exporting || loadingList || Boolean(error) || searchDraft.trim() !== query.search}>
                            <Download aria-hidden="true" className="h-4 w-4" />
                            {exporting ? 'Exporting...' : 'Export CSV'}
                        </button>
                        <button type="button" onClick={() => setShowImport(true)} className={toolbarButton}>
                            <Upload aria-hidden="true" className="h-4 w-4" />
                            Import CSV
                        </button>
                        <button type="button" onClick={() => setShowReceipt(true)}
                            disabled={loadingCategories || Boolean(categoryError)} className={toolbarButton}>
                            <Receipt aria-hidden="true" className="h-4 w-4" />
                            Upload receipt
                        </button>
                        <button type="button" onClick={() => setForm({ transaction: null })}
                            disabled={loadingCategories || Boolean(categoryError)}
                            className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-50">
                            <Plus aria-hidden="true" className="h-4 w-4" />
                            Add transaction
                        </button>
                    </div>
                </div>

                {showFilters && (
                    <div id="transaction-filters" className="mb-6 grid items-end gap-3 rounded-lg bg-gray-50 p-4 sm:grid-cols-3 lg:grid-cols-4">
                        <label className="min-w-0 space-y-1 text-sm font-medium text-gray-700">
                            <span>Category</span>
                            <select value={query.categoryId} onChange={(event) => changeFilters({ categoryId: event.target.value })}
                                disabled={loadingCategories || Boolean(categoryError)} className={filterInput}>
                                <option value="">All categories</option>
                                {filterCategories.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.type})</option>)}
                            </select>
                        </label>
                        <label className="min-w-0 space-y-1 text-sm font-medium text-gray-700">
                            <span>From date</span>
                            <input type="date" value={query.from} onChange={(event) => changeFilters({ from: event.target.value })} className={filterInput} />
                        </label>
                        <label className="min-w-0 space-y-1 text-sm font-medium text-gray-700">
                            <span>To date</span>
                            <input type="date" value={query.to} onChange={(event) => changeFilters({ to: event.target.value })} className={filterInput} />
                        </label>
                        <button type="button" onClick={() => { setSearchDraft(''); setQuery(INITIAL_QUERY); }}
                            className="justify-self-start rounded-lg px-3 py-2 text-sm font-semibold text-primary hover:bg-primary/10">
                            Clear filters
                        </button>
                    </div>
                )}

                {categoryError && (
                    <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 text-sm text-red-600">
                        {categoryError}
                        <button className="font-semibold underline" type="button" onClick={() => setCategoryRevision((current) => current + 1)}>
                            Retry categories
                        </button>
                    </div>
                )}

                {!loadingList && !error && list.items.length ? (
                    <div role="region" aria-label="Scrollable transactions table" tabIndex={0}
                        className="max-w-full overflow-x-auto overscroll-x-contain focus-visible:outline-primary">
                        <table className="w-full min-w-[38rem] text-left text-sm text-gray-500">
                            <thead className="bg-gray-50 text-xs uppercase text-gray-700">
                                <tr>
                                    <th scope="col" className="px-6 py-3">Transaction</th>
                                    <th scope="col" className="px-6 py-3">Category</th>
                                    <th scope="col" className="px-6 py-3">Date</th>
                                    <th scope="col" className="px-6 py-3">Payment method</th>
                                    <th scope="col" className="px-6 py-3 text-right">Amount</th>
                                </tr>
                            </thead>
                            <tbody>
                                {list.items.map((transaction) => {
                                    const item = toRow(transaction);
                                    const isIncome = item.type === 'income';
                                    const DirectionIcon = isIncome ? ArrowDownLeft : ArrowUpRight;
                                    return (
                                        <tr key={item.id} onClick={() => setSelected(transaction)}
                                            className="cursor-pointer border-b bg-white transition-colors hover:bg-gray-50">
                                            <td className="w-1/3 px-6 py-4">
                                                <div className="flex items-center">
                                                    <span className={cn('mr-3 flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                                                        isIncome ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600')}>
                                                        <DirectionIcon aria-hidden="true" className="h-4 w-4" />
                                                    </span>
                                                    <div className="min-w-0 space-y-1">
                                                        <button type="button" className="block break-words text-left font-semibold text-gray-900 hover:underline">
                                                            {item.title}
                                                        </button>
                                                        {item.unusualSpending?.active && !item.unusualSpending.dismissedAt && (
                                                            <span className="inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                                                                Unusual spending
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4">{item.category}</td>
                                            <td className="whitespace-nowrap px-6 py-4">{item.date}</td>
                                            <td className="px-6 py-4">
                                                {item.paymentMethod ? <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700">{item.paymentMethod}</span> : '—'}
                                            </td>
                                            <td className={cn('whitespace-nowrap px-6 py-4 text-right font-bold', isIncome ? 'text-green-600' : 'text-gray-900')}>
                                                {formatTransactionAmount(item.amountPaise, item.type)}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="rounded-lg bg-gray-50 px-4 py-8 text-center text-sm text-gray-600">
                        {loadingList ? (
                            <p role="status">Loading transactions...</p>
                        ) : error ? (
                            <div role="alert" className="space-y-2 text-red-600">
                                <p>{error}</p>
                                {!invalidDates && <button type="button" onClick={reloadTransactions} className="font-semibold underline">Retry</button>}
                            </div>
                        ) : <p>No transactions found.</p>}
                    </div>
                )}

                {!loadingList && !error && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4">
                        <span className="text-sm text-gray-500">
                            Showing <span className="font-semibold text-gray-900">{first}–{last}</span> of <span className="font-semibold text-gray-900">{list.total}</span>
                        </span>
                        <nav aria-label="Transaction pages" className="flex space-x-2">
                            <button type="button" className={pageButton} disabled={query.page === 1}
                                onClick={() => setQuery((current) => ({ ...current, page: current.page - 1 }))}>Previous</button>
                            <button type="button" className={pageButton} disabled={last >= list.total}
                                onClick={() => setQuery((current) => ({ ...current, page: current.page + 1 }))}>Next</button>
                        </nav>
                    </div>
                )}
            </div>

            {selected && (
                <TransactionModal data={toRow(selected)} onClose={() => setSelected(null)} onDelete={deleteTransaction}
                    onReviewSpending={reviewUnusualSpending}
                    onEdit={loadingCategories || categoryError ? undefined : () => {
                        setForm({ transaction: selected });
                        setSelected(null);
                    }} />
            )}
            {form && (
                <TransactionForm transaction={form.transaction} receipt={form.receipt} categories={categories}
                    onClose={() => setForm(null)} onSave={saveTransaction} />
            )}
            {showReceipt && (
                <ReceiptUpload onClose={() => setShowReceipt(false)} onPreview={(receipt) => {
                    setShowReceipt(false);
                    setForm({ receipt });
                }} />
            )}
            {showImport && (
                <TransactionCsvImport onClose={() => setShowImport(false)} onImported={({ imported, skipped }) => {
                    toast.success(`Imported ${imported} ${imported === 1 ? 'transaction' : 'transactions'}${skipped ? ` · ${skipped} skipped` : ''}`);
                    setShowImport(false);
                    setQuery((current) => ({ ...current, page: 1 }));
                    reloadTransactions();
                    refreshUnread();
                }} />
            )}
        </MainLayout>
    );
}
