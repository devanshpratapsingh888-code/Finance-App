import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Percent, TrendingUp } from 'lucide-react';
import MainLayout from '../layout/MainLayout';
import AiInsights from '../components/dashboard/AiInsights';
import CashflowChart from '../components/dashboard/CashflowChart';
import { ReportMetric, ReportState } from '../components/dashboard/ReportPanel';
import SpendingForecast from '../components/dashboard/SpendingForecast';
import { useAuth } from '../context/AuthContext';
import { useReport } from '../hooks/useReport';
import { cn } from '../lib/utils';
import { formatINR } from '../utils/money';
import { formatReportMonth, summarizeCashflow } from '../utils/reporting';

const EMPTY_DATES = { from: '', to: '' };
export default function Insights() {
    const { currentUser } = useAuth();
    const [view, setView] = useState('monthly');
    const [draft, setDraft] = useState(EMPTY_DATES);
    const [dates, setDates] = useState(EMPTY_DATES);
    const summary = useReport('/analytics/summary');
    const comparison = summary.data?.comparison;
    const customDates = Boolean(dates.from || dates.to);
    const invalidDates = Boolean(draft.from && draft.to && draft.from > draft.to);

    const params = new URLSearchParams();
    if (dates.from) params.set('from', dates.from);
    if (dates.to) params.set('to', dates.to);
    if (view === 'yearly' && !customDates && comparison) {
        const year = Number(comparison.current.month.slice(0, 4));
        params.set('from', (year - 2) + '-01-01');
        params.set('to', year + '-12-31');
    }
    const needsCurrentYear = view === 'yearly' && !customDates && !comparison;
    const query = params.toString();
    const report = useReport(needsCurrentYear ? null : '/analytics/' + view + (query ? '?' + query : ''));
    const { income, expense, savingsRate } = summarizeCashflow(report.data ?? []);
    const netChange = comparison?.change?.net ?? 0;

    function applyDates(event) {
        event.preventDefault();
        if (!invalidDates) setDates(draft);
    }

    function clearDates() {
        setDraft(EMPTY_DATES);
        setDates(EMPTY_DATES);
    }

    const rangeLabel = customDates
        ? 'Custom dates'
        : view === 'monthly' ? 'Last 7 months' : 'Last 3 calendar years';

    return (
        <MainLayout title="Analytics">
            <div className="space-y-6">
                <section aria-label="Report filters" className="surface space-y-4 p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex gap-1 rounded-lg bg-[#eef4ee] p-1" role="group" aria-label="Analytics view">
                            {['monthly', 'yearly'].map((option) => (
                                <button key={option} type="button" aria-pressed={view === option} onClick={() => setView(option)}
                                    className={cn('min-h-11 rounded-md px-4 py-2 text-sm font-semibold capitalize',
                                        view === option ? 'bg-white text-primary shadow-sm' : 'text-gray-600 hover:text-gray-900')}>
                                    {option}
                                </button>
                            ))}
                        </div>
                        <span className="text-sm text-gray-500">{rangeLabel}</span>
                    </div>
                    <form className="flex flex-wrap items-end gap-3" onSubmit={applyDates}>
                        <label className="w-full min-w-0 space-y-1 text-sm font-medium text-gray-700 sm:w-40">
                            <span className="block">From date</span>
                            <input type="date" value={draft.from} onChange={(event) => setDraft({ ...draft, from: event.target.value })} className="ui-input" />
                        </label>
                        <label className="w-full min-w-0 space-y-1 text-sm font-medium text-gray-700 sm:w-40">
                            <span className="block">To date</span>
                            <input type="date" value={draft.to} onChange={(event) => setDraft({ ...draft, to: event.target.value })} className="ui-input" />
                        </label>
                        <button type="submit" disabled={invalidDates}
                            className="ui-button ui-primary">
                            Apply dates
                        </button>
                        <button type="button" onClick={clearDates} disabled={!customDates && !draft.from && !draft.to} className="ui-button ui-quiet">
                            Clear dates
                        </button>
                    </form>
                    {invalidDates && <p role="alert" className="text-sm text-red-600">The start date must be on or before the end date.</p>}
                </section>

                <ReportState report={needsCurrentYear ? summary : report} loadingText="Loading analytics...">
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <ReportMetric label="Income" value={formatINR(income)} detail="Selected period" icon={ArrowDownLeft} tone="text-green-700" />
                        <ReportMetric label="Expenses" value={formatINR(expense)} detail="Selected period" icon={ArrowUpRight} />
                        <ReportMetric label="Savings rate" value={savingsRate}
                            detail={income > 0 ? 'Net cash flow ÷ income' : 'No income in this period'} icon={Percent}
                            tone={income >= expense ? 'text-primary' : 'text-red-700'} />
                        <ReportState report={summary} loadingText="Loading month comparison...">
                            {comparison && (
                                <ReportMetric label="Net change vs. previous month"
                                    value={(netChange > 0 ? '+' : '') + formatINR(netChange)}
                                    detail={formatReportMonth(comparison.current.month) + ' vs. ' + formatReportMonth(comparison.previous.month)}
                                    icon={TrendingUp} tone={netChange < 0 ? 'text-red-700' : 'text-gray-900'} />
                            )}
                        </ReportState>
                    </div>
                    <div className="min-w-0">
                        <CashflowChart title={view === 'monthly' ? 'Monthly cashflow trend' : 'Yearly cashflow trend'} data={report.data ?? []} />
                    </div>
                </ReportState>
                <SpendingForecast />
                <AiInsights consent={currentUser.aiConsent} />
            </div>
        </MainLayout>
    );
}
