import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from 'recharts';
import { formatINR } from '../../utils/money';

const COLORS = ['#2F9E44', '#1F2937', '#6B7280', '#9CA3AF', '#D1D5DB'];

const ExpenseBreakdown = ({ expenses = [] }) => {
    const hasExpenses = expenses.some(({ value }) => value > 0);
    return (
        <div className="min-w-0 rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-100 sm:p-6">
            <div className="mb-4">
                <h2 className="text-lg font-bold text-gray-900">Expense Breakdown</h2>
                <p className="text-xs text-gray-500">This month</p>
            </div>

            <div className="h-[250px] w-full min-w-0 overflow-hidden">
                {hasExpenses ? <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 280, height: 250 }}>
                    <PieChart>
                        <Pie
                            data={expenses}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={80}
                            fill="#8884d8"
                            paddingAngle={5}
                            dataKey="value"
                        >
                            {expenses.map((entry, index) => (
                                <Cell key={entry.categoryId ?? `uncategorized-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                        </Pie>
                        <Tooltip formatter={(value) => formatINR(value)} />
                        <Legend
                            layout="horizontal"
                            verticalAlign="bottom"
                            align="center"
                            iconType="circle"
                            wrapperStyle={{ fontSize: '12px', fontWeight: 500 }}
                        />
                    </PieChart>
                </ResponsiveContainer> : (
                    <p className="grid h-full place-items-center rounded-lg bg-gray-50 px-4 text-center text-sm text-gray-500">
                        No expenses this month.
                    </p>
                )}
            </div>
        </div>
    );
};

export default ExpenseBreakdown;
