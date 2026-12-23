import { useState } from 'react';
import { ArrowDownLeft, ArrowRight, ArrowUpRight, Receipt } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/utils';
import { formatTransactionAmount } from '../../utils/money';
import TransactionModal from './TransactionModal';
import { EmptyState } from './ReportPanel';

export default function RecentTransactions({ transactions = [] }) {
    const [selected, setSelected] = useState(null);

    return (
        <section className="surface p-4 sm:p-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h2 className="section-title">Recent transactions</h2>
                <Link to="/transactions" className="ui-button ui-quiet px-2.5" aria-label="View all transactions">
                    View all <ArrowRight aria-hidden="true" className="h-4 w-4" />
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
                                            income ? 'bg-emerald-100 text-emerald-800' : 'bg-[#eef1eb] text-[#465949]')}>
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
                <EmptyState icon={Receipt} title="No recent transactions" description="Your latest income and expenses will appear here."
                    action={<Link to="/transactions" state={{ addTransaction: true }} className="ui-button ui-secondary">Add your first transaction</Link>} />
            )}

            {selected && <TransactionModal data={selected} onClose={() => setSelected(null)} />}
        </section>
    );
}
