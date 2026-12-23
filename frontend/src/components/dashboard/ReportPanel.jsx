import { AlertCircle, LoaderCircle } from 'lucide-react';
import { cn } from '../../lib/utils';

export function ReportState({ report, children, loadingText = 'Loading report...' }) {
    if (report.error) {
        return <EmptyState icon={AlertCircle} title="Couldn’t load this section" description={report.error} role="alert"
            action={<button type="button" onClick={report.retry} className="ui-button ui-secondary">Try again</button>} />;
    }
    if (report.loading) {
        return (
            <div role="status" className="surface flex min-h-32 items-center justify-center gap-2 p-5 text-center text-sm text-text-secondary">
                <LoaderCircle aria-hidden="true" className="h-4 w-4 text-primary motion-safe:animate-spin" /> {loadingText}
            </div>
        );
    }
    return children;
}

export function EmptyState({ icon: Icon, title, description, action, role }) {
    return (
        <div role={role} className="flex min-h-32 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#dce6dc] bg-[#f8faf7] px-4 py-6 text-center">
            {Icon && <span className="mb-1 grid h-10 w-10 place-items-center rounded-lg bg-[#e8f0e6] text-primary">
                <Icon aria-hidden="true" className="h-5 w-5" />
            </span>}
            <p className="text-sm font-semibold text-text-primary">{title}</p>
            {description && <p className="max-w-[34ch] break-words text-sm leading-5 text-text-secondary">{description}</p>}
            {action && <div className="mt-1">{action}</div>}
        </div>
    );
}

export function ReportMetric({ label, value, detail, icon: Icon, tone = 'text-gray-900' }) {
    return (
        <section className="surface flex flex-col p-4 sm:p-5">
            <div className="flex min-h-9 items-center justify-between gap-2">
                <h2 className="text-sm font-medium leading-5 text-text-secondary">{label}</h2>
                {Icon && <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#f0f5ef]', tone)}>
                    <Icon aria-hidden="true" className="h-[18px] w-[18px]" />
                </span>}
            </div>
            <p className={cn('mt-3 break-words text-[clamp(1.35rem,2.1vw,1.8rem)] font-semibold leading-tight tracking-[-0.045em] tabular-nums', tone)}>{value}</p>
            {detail && <p className="mt-2 text-xs leading-5 text-text-secondary">{detail}</p>}
        </section>
    );
}
