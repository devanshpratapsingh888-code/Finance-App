import { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Download, Filter, LoaderCircle, Plus, Receipt, Search, Upload } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import MainLayout from '../layout/MainLayout';
import { cn } from '../lib/utils';
import TransactionForm from '../components/dashboard/TransactionForm';
import TransactionModal from '../components/dashboard/TransactionModal';
import TransactionCsvImport from '../components/dashboard/TransactionCsvImport';
import RecurringExpenses from '../components/dashboard/RecurringExpenses';
import { EmptyState } from '../components/dashboard/ReportPanel';
import { useNotifications } from '../context/NotificationsContext';
import { useReport } from '../hooks/useReport';
import api, { getApiErrorMessage } from '../services/api';
import { formatTransactionAmount, transactionToTableRow } from '../utils/money';

const PAGE_SIZE = 10;
const INITIAL_QUERY = { type: '', categoryId: '', from: '', to: '', search: '', page: 1 };
const TYPES = [
    { value: '', label: 'All' },
    { value: 'income', label: 'Income' },
    { value: 'expense', label: 'Expense' },
];
const pageButton = 'ui-button ui-secondary';

export default function Transactions() {
    const { pathname, state } = useLocation();
    const navigate = useNavigate();
    const { refreshUnread } = useNotifications();
    const recurring = useReport('/recurring');
    const [query, setQuery] = useState(INITIAL_QUERY);
    const [searchDraft, setSearchDraft] = useState('');
    const [showFilters, setShowFilters] = useState(false);
    const [revision, setRevision] = useState(0);
    const [categoryRevision, setCategoryRevision] = useState(0);
    const [categoryResult, setCategoryResult] = useState({ revision: -1, categories: [], error: '' });
    const [list, setList] = useState({ key: '', revision: -1, items: [], total: 0, error: '' });
    const [selected, setSelected] = useState(null);
    const [form, setForm] = useState(() => state?.addTransaction ? { transaction: null } : null);
    const [showImport, setShowImport] = useState(false);
    const [exporting, setExporting] = useState(false);

    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
        if (value) params.set(key, value);
    }
    params.set('limit', PAGE_SIZE);
    const queryKey = params.toString();
    const invalidDates = Boolean(query.from && query.to && query.from > query.to);
    const filterCount = [query.categoryId, query.from, query.to].filter(Boolean).length;

    useEffect(() => {
        if (state?.addTransaction) navigate(pathname, { replace: true, state: null });
    }, [navigate, pathname, state]);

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
        recurring.retry();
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
            toast.success('CSV downloaded. For spreadsheet use, import text columns as Text.', { duration: 6000 });
        } catch (requestError) {
            toast.error(getApiErrorMessage(requestError, 'Could not export transactions.'));
        } finally {
            setExporting(false);
        }
    }

    async function saveTransaction(fields) {
        if (form.transaction) {
            await api.put('/transactions/' + form.transaction.id, fields);
        } else {
            await api.post('/transactions', fields);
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
        <MainLayout title="Transactions" actions={(
            <button type="button" onClick={() => setForm({ transaction: null })}
                disabled={loadingCategories || Boolean(categoryError)} className="ui-button ui-primary">
                <Plus aria-hidden="true" className="h-4 w-4" /> Add transaction
            </button>
        )}>
            <div className="surface mb-6 p-3 sm:p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="relative w-full min-w-0 sm:max-w-xs">
                        <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                        <input
                            type="search"
                            aria-label="Search transactions"
                            value={searchDraft}
                            onChange={(event) => setSearchDraft(event.target.value)}
                            placeholder="Search title or description"
                            className="ui-input pl-9"
                        />
                    </div>

                    <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => setShowImport(true)} className="ui-button ui-secondary">
                            <Upload aria-hidden="true" className="h-4 w-4" /> Import CSV
                        </button>
                        <button type="button" onClick={exportCsv} className="ui-button ui-secondary"
                            disabled={exporting || loadingList || Boolean(error) || searchDraft.trim() !== query.search}>
                            <Download aria-hidden="true" className="h-4 w-4" /> {exporting ? 'Exporting...' : 'Export CSV'}
                        </button>
                    </div>
                </div>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#e8eee6] pt-3">
                    <div role="group" aria-label="Transaction type" className="flex max-w-full flex-wrap gap-1 rounded-lg bg-[#eef4ee] p-1">
                        {TYPES.map(({ value, label }) => (
                            <button key={label} type="button" aria-pressed={query.type === value}
                                onClick={() => { if (query.type !== value) changeFilters({ type: value, categoryId: '' }); }}
                                className={cn('min-h-11 rounded-md px-3 text-sm font-semibold transition-colors', query.type === value ? 'bg-white text-primary shadow-sm' : 'text-text-secondary hover:bg-white/70')}>
                                {label}
                            </button>
                        ))}
                    </div>
                    <button type="button" aria-expanded={showFilters} aria-controls="transaction-filters"
                        onClick={() => setShowFilters((visible) => !visible)} className="ui-button ui-secondary">
                        <Filter aria-hidden="true" className="h-4 w-4" /> Filters{filterCount > 0 ? ` (${filterCount})` : ''}
                    </button>
                </div>

                {showFilters && (
                    <div id="transaction-filters" className="mb-6 grid items-end gap-3 rounded-lg bg-gray-50 p-4 sm:grid-cols-3 lg:grid-cols-4">
                        <label className="min-w-0 space-y-1 text-sm font-medium text-gray-700">
                            <span>Category</span>
                            <select value={query.categoryId} onChange={(event) => changeFilters({ categoryId: event.target.value })}
                                disabled={loadingCategories || Boolean(categoryError)} className="ui-input">
                                <option value="">All categories</option>
                                {filterCategories.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.type})</option>)}
                            </select>
                        </label>
                        <label className="min-w-0 space-y-1 text-sm font-medium text-gray-700">
                            <span>From date</span>
                            <input type="date" value={query.from} onChange={(event) => changeFilters({ from: event.target.value })} className="ui-input" />
                        </label>
                        <label className="min-w-0 space-y-1 text-sm font-medium text-gray-700">
                            <span>To date</span>
                            <input type="date" value={query.to} onChange={(event) => changeFilters({ to: event.target.value })} className="ui-input" />
                        </label>
                        <button type="button" onClick={() => { setSearchDraft(''); setQuery(INITIAL_QUERY); }}
                            className="ui-button ui-quiet justify-self-start">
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
                    <>
                    <p id="ledger-scroll-help" className="mb-2 text-xs text-text-secondary sm:hidden">Scroll the table to see category, date, and payment method.</p>
                    <div role="region" aria-label="Scrollable transactions table" tabIndex={0}
                        aria-describedby="ledger-scroll-help"
                        className="max-w-full overflow-x-auto overscroll-x-contain rounded-lg border border-[#e3e9e1]">
                        <table className="w-full min-w-[37rem] text-left text-sm text-text-secondary">
                            <thead className="bg-[#f0f5ef] text-xs text-text-primary">
                                <tr>
                                    <th scope="col" className="px-3 py-3 sm:px-4">Transaction</th>
                                    <th scope="col" className="px-3 py-3 sm:px-4">Category</th>
                                    <th scope="col" className="px-3 py-3 sm:px-4">Date</th>
                                    <th scope="col" className="px-3 py-3 sm:px-4">Payment method</th>
                                    <th scope="col" className="sticky right-0 bg-[#f0f5ef] px-3 py-3 text-right sm:static sm:px-4">Amount</th>
                                </tr>
                            </thead>
                            <tbody>
                                {list.items.map((transaction) => {
                                    const item = toRow(transaction);
                                    const isIncome = item.type === 'income';
                                    const DirectionIcon = isIncome ? ArrowDownLeft : ArrowUpRight;
                                    return (
                                        <tr key={item.id} className="group border-t border-[#e8eee6] bg-white even:bg-[#fbfcfa] hover:bg-[#f2f7f1]">
                                            <td className="w-1/3 px-3 py-2 sm:px-4">
                                                <div className="flex items-center">
                                                    <span className={cn('mr-2 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg sm:mr-3',
                                                        isIncome ? 'bg-emerald-100 text-emerald-800' : 'bg-[#eef1eb] text-[#465949]')}>
                                                        <DirectionIcon aria-hidden="true" className="h-4 w-4" />
                                                    </span>
                                                    <div className="min-w-0 space-y-1">
                                                        <button type="button" onClick={() => setSelected(transaction)} className="block min-h-11 break-words rounded py-2 text-left font-semibold text-text-primary hover:text-primary hover:underline">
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
                                            <td className="max-w-36 break-words px-3 py-3 sm:px-4">{item.category}</td>
                                            <td className="whitespace-nowrap px-3 py-3 sm:px-4">{item.date}</td>
                                            <td className="max-w-36 break-words px-3 py-3 sm:px-4">
                                                {item.paymentMethod ? <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700">{item.paymentMethod}</span> : '—'}
                                            </td>
                                            <td className={cn('sticky right-0 whitespace-nowrap bg-white px-3 py-3 text-right font-semibold tabular-nums shadow-[-1px_0_0_#e3e9e1] group-even:bg-[#fbfcfa] group-hover:bg-[#f2f7f1] sm:static sm:bg-transparent sm:px-4 sm:shadow-none', isIncome ? 'text-primary' : 'text-text-primary')}>
                                                {formatTransactionAmount(item.amountPaise, item.type)}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    </>
                ) : (
                    <div className="min-w-0 rounded-lg bg-[#f8faf7] text-center text-sm text-text-secondary">
                        {loadingList ? (
                            <p role="status" className="flex min-h-32 items-center justify-center gap-2"><LoaderCircle aria-hidden="true" className="h-4 w-4 text-primary motion-safe:animate-spin" /> Loading transactions...</p>
                        ) : error ? (
                            <div role="alert" className="space-y-2 px-4 py-8 text-red-700">
                                <p>{error}</p>
                                {!invalidDates && <button type="button" onClick={reloadTransactions} className="font-semibold underline">Retry</button>}
                            </div>
                        ) : <EmptyState icon={Receipt} title="No transactions found"
                            description={query.search || query.type || filterCount ? 'Try another search or clear the filters.' : 'Add income or an expense to start your ledger.'}
                            action={query.search || query.type || filterCount ? <button type="button" onClick={() => { setSearchDraft(''); setQuery(INITIAL_QUERY); }} className="ui-button ui-secondary">Clear filters</button> : null} />}
                    </div>
                )}

                {!loadingList && !error && list.total > 0 && (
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
            <RecurringExpenses report={recurring} />

            {selected && (
                <TransactionModal data={toRow(selected)} onClose={() => setSelected(null)} onDelete={deleteTransaction}
                    onReviewSpending={reviewUnusualSpending}
                    onEdit={loadingCategories || categoryError ? undefined : () => {
                        setForm({ transaction: selected });
                        setSelected(null);
                    }} />
            )}
            {form && !loadingCategories && !categoryError && (
                <TransactionForm transaction={form.transaction} categories={categories}
                    onClose={() => setForm(null)} onSave={saveTransaction} />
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
