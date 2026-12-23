import { Wallet } from 'lucide-react';
import { formatINR } from '../../utils/money';

const BalanceCard = ({ balance }) => {
    return (
        <section className="relative isolate min-w-0 overflow-hidden rounded-xl border border-[#1c4934] bg-[#153d2a] p-4 text-white sm:p-5">
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-16 -right-12 -z-10 h-48 w-48 rounded-full border border-[#c4eaa3]/20 ring-[24px] ring-[#c4eaa3]/10" />
            <div className="flex min-h-9 items-center justify-between gap-3">
                <h2 className="text-sm font-medium text-[#deedde]">Total balance</h2>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/10 text-[#d6f3a8]">
                    <Wallet aria-hidden="true" className="h-[18px] w-[18px]" />
                </span>
            </div>
            <p className="mt-3 break-words text-[clamp(1.55rem,2.7vw,2rem)] font-semibold leading-tight tracking-[-0.05em] tabular-nums">{formatINR(balance)}</p>
            <p className="mt-2 text-xs leading-5 text-[#deedde]">All recorded income minus expenses</p>
        </section>
    );
};

export default BalanceCard;
