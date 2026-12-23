import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { ChartNoAxesColumnIncreasing, ChevronDown } from 'lucide-react';
import { formatINR } from '../../utils/money';
import { formatReportMonth } from '../../utils/reporting';
import { EmptyState } from './ReportPanel';

const axisAmount = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', notation: 'compact', maximumFractionDigits: 1 });
const series = [{ key: 'Income', color: '#2f7750' }, { key: 'Expense', label: 'Expenses', color: '#9aac99' }];

const CashflowChart = ({ data = [], title = 'Cashflow', controls }) => {
    const hasData = data.some(({ Income, Expense }) => Income > 0 || Expense > 0);
    return (
        <section className="surface flex h-full flex-col p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="section-title">{title}</h2>
                {controls}
            </div>
            {hasData ? (
                <>
                <ul aria-label="Cashflow legend" className="mb-2 flex flex-wrap gap-4 text-xs font-medium text-text-secondary">
                    {series.map(({ key, label, color }) => <li key={key} className="flex items-center gap-2">
                        <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: color }} />{label ?? key}
                    </li>)}
                </ul>
                <div className="h-56 w-full min-w-0 overflow-hidden sm:h-[258px]" aria-hidden="true">
                <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 280, height: 224 }}>
                    <BarChart
                        data={data}
                        accessibilityLayer={false} barGap={3}
                        margin={{ top: 10, right: 4, left: 0, bottom: 3 }}
                    >
                        <CartesianGrid vertical={false} stroke="#e8eee6" />
                        <XAxis
                            dataKey="name"
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: '#536259', fontSize: 11 }}
                            minTickGap={14} dy={6}
                        />
                        <YAxis
                            width={55}
                            tickCount={5}
                            tickFormatter={(value) => axisAmount.format(value / 100)}
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: '#536259', fontSize: 11 }}
                        />
                        <Tooltip
                            formatter={(value, key) => [formatINR(value), key === 'Expense' ? 'Expenses' : key]}
                            labelFormatter={(label, items) => {
                                const month = items?.[0]?.payload?.month;
                                return month ? formatReportMonth(month) : label;
                            }}
                            cursor={{ fill: '#f0f5ef' }}
                            contentStyle={{ borderRadius: '10px', borderColor: '#dee6de', boxShadow: '0 6px 14px rgb(23 52 38 / 0.10)' }}
                        />
                        {series.map(({ key, color }) => <Bar key={key} dataKey={key} fill={color} radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false} />)}
                    </BarChart>
                </ResponsiveContainer>
                </div>
                <details className="mt-auto border-t border-[#e8eee6] pt-2">
                    <summary className="flex min-h-9 cursor-pointer list-none items-center gap-1.5 rounded text-sm font-medium text-primary [&::-webkit-details-marker]:hidden">
                        View chart data <ChevronDown aria-hidden="true" className="h-4 w-4" />
                    </summary>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm text-text-secondary">
                            <caption className="sr-only">{title} amounts in INR</caption>
                            <thead><tr><th scope="col">Period</th><th scope="col" className="text-right">Income</th><th scope="col" className="text-right">Expenses</th></tr></thead>
                            <tbody className="divide-y divide-[#e8eee6] tabular-nums">
                                {data.map(({ name, month, Income, Expense }) => <tr key={month ?? name}>
                                    <th scope="row" className="py-2 font-medium">{month ? formatReportMonth(month) : name}</th>
                                    <td className="pl-2 text-right">{formatINR(Income)}</td>
                                    <td className="pl-2 text-right">{formatINR(Expense)}</td>
                                </tr>)}
                            </tbody>
                        </table>
                    </div>
                </details>
                </>
            ) : <div className="my-auto"><EmptyState icon={ChartNoAxesColumnIncreasing} title="No cashflow for this period" description="Recorded income and expenses will appear here." /></div>}
        </section>
    );
};

export default CashflowChart;
