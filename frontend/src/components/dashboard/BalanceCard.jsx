import { Wallet } from 'lucide-react';
import { formatINR } from '../../utils/money';

const BalanceCard = ({ balance, name }) => {
    return (
        <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-gray-900 to-gray-800 p-6 text-white shadow-lg">
            <div className="flex items-start justify-between">
                <div>
                    <h2 className="text-sm font-semibold text-gray-300">Total Balance</h2>
                    <p className="mt-2 break-words text-2xl font-bold tracking-tight tabular-nums">{formatINR(balance)}</p>
                </div>
                <Wallet aria-hidden="true" className="h-6 w-6 text-gray-400" />
            </div>

            <p className="mt-3 text-xs font-medium text-gray-300">{name}</p>

            {/* Abstract circles for decoration */}
            <div className="absolute -right-6 -top-6 h-32 w-32 rounded-full bg-white/5 blur-2xl"></div>
            <div className="absolute -bottom-10 -left-6 h-40 w-40 rounded-full bg-primary/20 blur-3xl"></div>
        </div>
    );
};

export default BalanceCard;
