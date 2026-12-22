import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { formatINR } from '../../utils/money';
import { formatReportMonth } from '../../utils/reporting';

const CashflowChart = ({ data = [], title = 'Cashflow', controls }) => {
    const hasData = data.some(({ Income, Expense }) => Income > 0 || Expense > 0);
    return (
        <div className="min-w-0 rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-100 sm:p-6">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-gray-900">{title}</h2>
                {controls}
            </div>

            <div className="h-64 w-full min-w-0 overflow-hidden sm:h-[300px]">
                {hasData ? <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 280, height: 256 }}>
                    <BarChart
                        data={data}
                        margin={{ top: 20, right: 12, left: 0, bottom: 5 }}
                    >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                        <XAxis
                            dataKey="name"
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: '#6B7280', fontSize: 12 }}
                            dy={10}
                        />
                        <YAxis
                            width={98}
                            allowDecimals={false}
                            tickFormatter={formatINR}
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: '#6B7280', fontSize: 12 }}
                        />
                        <Tooltip
                            formatter={(value) => formatINR(value)}
                            labelFormatter={(label, items) => {
                                const month = items?.[0]?.payload?.month;
                                return month ? formatReportMonth(month) : label;
                            }}
                            cursor={{ fill: '#F3F4F6' }}
                            contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                        />
                        <Legend
                            verticalAlign="top"
                            height={36}
                            iconType="circle"
                            wrapperStyle={{ fontSize: '12px', fontWeight: 500 }}
                        />
                        <Bar
                            dataKey="Income"
                            fill="#2F9E44"
                            radius={[4, 4, 0, 0]}
                            barSize={20}
                        />
                        <Bar
                            dataKey="Expense"
                            fill="#1F2937"
                            radius={[4, 4, 0, 0]}
                            barSize={20}
                        />
                    </BarChart>
                </ResponsiveContainer> : (
                    <p className="grid h-full place-items-center rounded-lg bg-gray-50 px-4 text-center text-sm text-gray-500">
                        No income or expenses in this period.
                    </p>
                )}
            </div>
        </div>
    );
};

export default CashflowChart;
