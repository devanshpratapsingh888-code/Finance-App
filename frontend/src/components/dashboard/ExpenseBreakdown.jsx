import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { ChevronDown, ChartPie } from 'lucide-react';
import { formatINR } from '../../utils/money';
import { EmptyState } from './ReportPanel';

const colors = ['#266045', '#61976b', '#b6cf96', '#ae8251', '#c7d5c2'];

function CategoryAmount({ name, value, color }) {
    return (
        <li className="flex min-w-0 items-start justify-between gap-3 py-1.5 text-sm">
            <span className="flex min-w-0 items-baseline gap-2 break-words text-text-secondary">
                {color && <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: color }} />}
                <span className="min-w-0 break-words">{name}</span>
            </span>
            <span className="max-w-[50%] break-words text-right font-semibold tabular-nums text-text-primary">{formatINR(value)}</span>
        </li>
    );
}

export default function ExpenseBreakdown({ expenses = [] }) {
    const ordered = expenses.filter(({ value }) => value > 0).sort((first, second) => second.value - first.value);
    const rest = ordered.length > colors.length ? ordered.slice(4) : [];
    const slices = rest.length ? [...ordered.slice(0, 4), {
        id: 'remaining-categories', name: 'Other categories', value: rest.reduce((sum, item) => sum + item.value, 0),
    }] : ordered;
    const total = ordered.reduce((sum, item) => sum + item.value, 0);

    return (
        <section className="surface flex h-full flex-col p-4 sm:p-5">
            <div>
                <h2 className="section-title">Spending by category</h2>
                <p className="mt-1 text-xs text-text-secondary">This month</p>
            </div>
            {slices.length ? (
                <div className="flex min-w-0 flex-1 flex-col justify-center gap-2">
                    <div className="relative mx-auto h-40 w-full max-w-64" aria-hidden="true">
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-0.5">
                            <span className="text-xs text-text-secondary">Total spent</span>
                            <span className="max-w-28 break-words text-center text-[0.95rem] font-semibold leading-tight tracking-tight tabular-nums text-text-primary">{formatINR(total)}</span>
                        </div>
                        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 200, height: 160 }}>
                            <PieChart accessibilityLayer={false}>
                                <Pie data={slices} dataKey="value" nameKey="name" innerRadius={57} outerRadius={75}
                                    stroke="#fff" strokeWidth={2} paddingAngle={slices.length > 1 ? 2 : 0} isAnimationActive={false}>
                                    {slices.map((item, index) => <Cell key={item.id ?? item.categoryId ?? item.name} fill={colors[index]} />)}
                                </Pie>
                                <Tooltip formatter={(value) => formatINR(value)} />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                    <ul aria-label="Category amounts" className="divide-y divide-[#e8eee6]">
                        {slices.map((item, index) => <CategoryAmount key={item.id ?? item.categoryId ?? item.name} {...item} color={colors[index]} />)}
                    </ul>
                    {rest.length > 0 && <details className="rounded-lg bg-[#f5f8f3] px-2">
                        <summary className="flex min-h-10 cursor-pointer list-none items-center gap-1.5 rounded text-sm font-medium text-primary [&::-webkit-details-marker]:hidden">
                            Show {rest.length} more categories <ChevronDown aria-hidden="true" className="h-4 w-4" />
                        </summary>
                        <ul>{rest.map((item) => <CategoryAmount key={item.categoryId ?? item.name} {...item} />)}</ul>
                    </details>}
                </div>
            ) : <div className="my-auto pt-4"><EmptyState icon={ChartPie} title="No expenses this month" description="Add a categorized expense to see where your money goes." /></div>}
        </section>
    );
}
