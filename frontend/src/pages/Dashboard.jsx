import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, CalendarDays, PiggyBank, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import MainLayout from '../layout/MainLayout';
import BalanceCard from '../components/dashboard/BalanceCard';
import RecentTransactions from '../components/dashboard/RecentTransactions';
import CashflowChart from '../components/dashboard/CashflowChart';
import ExpenseBreakdown from '../components/dashboard/ExpenseBreakdown';
import SavingPlans from '../components/dashboard/SavingPlans';
import { ReportMetric, ReportState } from '../components/dashboard/ReportPanel';
import { useReport } from '../hooks/useReport';
import { formatINR, transactionToTableRow } from '../utils/money';
import { formatReportMonth, startOfOffsetMonth } from '../utils/reporting';

export default function Dashboard() {
    const [months, setMonths] = useState(7);
    const summary = useReport('/analytics/summary');
    const categories = useReport('/analytics/categories');
    const recent = useReport('/transactions?limit=5');
    const categoryList = useReport('/categories');

    const currentMonth = summary.data?.comparison?.current?.month;
    const cashflowPath = months === 7 ? '/analytics/monthly' : currentMonth
        ? '/analytics/monthly?from=' + startOfOffsetMonth(currentMonth, -11)
        : null;
    const cashflow = useReport(cashflowPath);
    const categoryNames = new Map((categoryList.data?.categories ?? []).map(({ id, name }) => [id, name]));
    const recentRows = (recent.data?.items ?? []).map((record) =>
        transactionToTableRow(record, categoryNames.get(record.categoryId)));
    const metrics = summary.data;

    return (
        <MainLayout title="Overview" actions={(
            <>
                {currentMonth && <span className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#dee6de] bg-white px-3 text-sm font-medium text-text-secondary">
                    <CalendarDays aria-hidden="true" className="h-4 w-4 text-primary" /> {formatReportMonth(currentMonth)}
                </span>}
                <Link to="/transactions" state={{ addTransaction: true }} className="ui-button ui-primary">
                    <Plus aria-hidden="true" className="h-4 w-4" /> Add transaction
                </Link>
            </>
        )}>
            <div className="space-y-5 sm:space-y-6">
                <ReportState report={summary} loadingText="Loading balances...">
                    {metrics && (
                        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-[minmax(0,1.25fr)_repeat(3,minmax(0,1fr))]">
                            <BalanceCard balance={metrics.balance} />
                            <ReportMetric label="Income" value={formatINR(metrics.income)} detail="This month"
                                icon={ArrowDownLeft} tone="text-green-700" />
                            <ReportMetric label="Expenses" value={formatINR(metrics.expense)} detail="This month"
                                icon={ArrowUpRight} />
                            <ReportMetric label="Savings" value={formatINR(metrics.savings)} detail="Across all goals"
                                icon={PiggyBank} tone="text-primary" />
                        </div>
                    )}
                </ReportState>

                <div className="grid gap-5 sm:gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
                    <div className="min-w-0">
                        <ReportState report={cashflowPath ? cashflow : summary} loadingText="Loading cashflow...">
                            <CashflowChart data={cashflow.data ?? []} controls={(
                                <select aria-label="Cashflow range" value={months} onChange={(event) => setMonths(Number(event.target.value))}
                                    className="ui-input w-auto font-medium text-text-secondary">
                                    <option value={7}>Last 7 months</option>
                                    <option value={12}>Last 12 months</option>
                                </select>
                            )} />
                        </ReportState>
                    </div>
                    <div className="min-w-0">
                        <ReportState report={categories} loadingText="Loading expense categories...">
                            <ExpenseBreakdown expenses={categories.data ?? []} />
                        </ReportState>
                    </div>
                </div>

                <div className="grid gap-5 sm:gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
                    <div className="min-w-0">
                        <ReportState report={recent} loadingText="Loading recent transactions...">
                            <RecentTransactions transactions={recentRows} />
                        </ReportState>
                    </div>
                    <SavingPlans />
                </div>
            </div>
        </MainLayout>
    );
}
