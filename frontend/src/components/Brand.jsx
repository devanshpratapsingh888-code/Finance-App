import { ChartNoAxesColumnIncreasing } from 'lucide-react';
import { cn } from '../lib/utils';

export default function Brand({ inverse = false }) {
    return (
        <span className={cn('inline-flex items-center gap-2.5 text-lg font-bold tracking-[-0.045em]', inverse ? 'text-white' : 'text-text-primary')}>
            <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-lg', inverse ? 'bg-[#d6f3a8] text-[#183d2b]' : 'bg-primary text-white')}>
                <ChartNoAxesColumnIncreasing aria-hidden="true" className="h-[19px] w-[19px]" strokeWidth={2.5} />
            </span>
            FinTrack
        </span>
    );
}
