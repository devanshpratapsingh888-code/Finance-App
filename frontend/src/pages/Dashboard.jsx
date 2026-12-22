import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, PiggyBank } from 'lucide-react';
import MainLayout from '../layout/MainLayout';
import BalanceCard from '../components/dashboard/BalanceCard';
import RecentTransactions from '../components/dashboard/RecentTransactions';
import CashflowChart from '../components/dashboard/CashflowChart';
import ExpenseBreakdown from '../components/dashboard/ExpenseBreakdown';
import SavingPlans from '../components/dashboard/SavingPlans';
import { ReportMetric, ReportState } from '../components/dashboard/ReportPanel';
import { useAuth } from '../context/AuthContext';
import { useReport } from '../hooks/useReport';
import { formatINR, transactionToTableRow } from '../utils/money';
import { startOfOffsetMonth } from '../utils/reporting';

export default function Dashboard() {
    const { currentUser } = useAuth();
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
        <MainLayout title="Overview">
            <div className="space-y-6">
                <ReportState report={summary} loadingText="Loading balances...">
                    {metrics && (
                        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                            <BalanceCard balance={metrics.balance} name={currentUser.name} />
                            <ReportMetric label="Income" value={formatINR(metrics.income)} detail="This month"
                                icon={ArrowDownLeft} tone="text-green-700" />
                            <ReportMetric label="Expenses" value={formatINR(metrics.expense)} detail="This month"
                                icon={ArrowUpRight} />
                            <ReportMetric label="Savings" value={formatINR(metrics.savings)} detail="Across all goals"
                                icon={PiggyBank} tone="text-primary" />
                        </div>
                    )}
                </ReportState>

                <div className="grid gap-6 lg:grid-cols-3">
                    <div className="min-w-0 lg:col-span-2">
                        <ReportState report={cashflowPath ? cashflow : summary} loadingText="Loading cashflow...">
                            <CashflowChart data={cashflow.data ?? []} controls={(
                                <select aria-label="Cashflow range" value={months} onChange={(event) => setMonths(Number(event.target.value))}
                                    className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1 text-xs font-medium text-gray-600 focus:outline-none focus:ring-2 focus:ring-primary/20">
                                    <option value={7}>Last 7 Months</option>
                                    <option value={12}>Last 12 Months</option>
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

                <div className="grid gap-6 lg:grid-cols-3">
                    <div className="min-w-0 lg:col-span-2">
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
