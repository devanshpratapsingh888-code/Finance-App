import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';
import { formatTransactionAmount } from '../../utils/money';
import TransactionModal from './TransactionModal';

export default function RecentTransactions({ transactions = [] }) {
    const [selected, setSelected] = useState(null);

    return (
        <div className="min-w-0 rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-100 sm:p-6">
            <div className="mb-6 flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-gray-900">Recent Transactions</h2>
                <Link to="/transactions" className="shrink-0 text-sm font-medium text-primary hover:text-primary-hover hover:underline">
                    View All
                </Link>
            </div>

            {transactions.length ? (
                <ul className="divide-y divide-gray-100">
                    {transactions.map((item) => {
                        const income = item.type === 'income';
                        const Icon = income ? ArrowDownLeft : ArrowUpRight;
                        return (
                            <li key={item.id}>
                                <button type="button" onClick={() => setSelected(item)}
                                    className="flex w-full min-w-0 items-center justify-between gap-2 rounded-lg px-2 py-3 text-left transition-colors hover:bg-gray-50 sm:gap-4">
                                    <span className="flex min-w-0 items-center gap-3">
                                        <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
                                            income ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600')}>
                                            <Icon aria-hidden="true" className="h-5 w-5" />
                                        </span>
                                        <span className="min-w-0">
                                            <span className="block truncate text-sm font-semibold text-gray-900">{item.title}</span>
                                            <span className="block break-words text-xs text-gray-500">{item.category} · {item.date}</span>
                                        </span>
                                    </span>
                                    <span className={cn('max-w-[45%] shrink-0 break-words text-right text-sm font-bold tabular-nums',
                                        income ? 'text-green-700' : 'text-gray-900')}>
                                        {formatTransactionAmount(item.amountPaise, item.type)}
                                    </span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <p className="rounded-lg bg-gray-50 p-6 text-center text-sm text-gray-500">No recent transactions.</p>
            )}

            {selected && <TransactionModal data={selected} onClose={() => setSelected(null)} />}
        </div>
    );
}
