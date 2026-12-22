import { BarChart3 } from 'lucide-react';

export default function Brand() {
    return (
        <span className="inline-flex items-center gap-2.5 text-xl font-bold tracking-tight text-gray-900">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary text-white">
                <BarChart3 aria-hidden="true" className="h-5 w-5" />
            </span>
            FinTrack
        </span>
    );
}
