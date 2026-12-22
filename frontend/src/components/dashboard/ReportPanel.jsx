import { cn } from '../../lib/utils';

export function ReportState({ report, children, loadingText = 'Loading report...' }) {
    if (report.loading || report.error) {
        return (
            <div className="flex min-h-32 flex-col items-center justify-center gap-3 rounded-xl bg-white p-6 text-center text-sm shadow-sm ring-1 ring-gray-100">
                {report.error ? (
                    <>
                        <p role="alert" className="text-red-600">{report.error}</p>
                        <button type="button" onClick={report.retry} className="font-semibold text-primary hover:underline">Retry</button>
                    </>
                ) : <p role="status" className="text-gray-500">{loadingText}</p>}
            </div>
        );
    }
    return children;
}

export function ReportMetric({ label, value, detail, icon: Icon, tone = 'text-gray-900' }) {
    return (
        <section className="min-w-0 rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-100">
            <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-gray-600">{label}</h2>
                {Icon && <Icon aria-hidden="true" className={cn('h-5 w-5 shrink-0', tone)} />}
            </div>
            <p className={cn('mt-3 break-words text-2xl font-bold tabular-nums', tone)}>{value}</p>
            {detail && <p className="mt-2 text-xs text-gray-500">{detail}</p>}
        </section>
    );
}
