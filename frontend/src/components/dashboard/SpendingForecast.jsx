import { useReport } from '../../hooks/useReport';
import { cn } from '../../lib/utils';
import { formatINR } from '../../utils/money';
import { formatReportMonth } from '../../utils/reporting';
import { ReportState } from './ReportPanel';

const confidenceTones = {
    high: 'bg-green-100 text-green-800',
    medium: 'bg-amber-100 text-amber-900',
    low: 'bg-gray-100 text-gray-700',
};

function Trend({ trend }) {
    if (trend.direction === 'flat') return 'Unchanged';
    return `${trend.direction === 'up' ? 'Up' : 'Down'} ${formatINR(Math.abs(trend.changePaise))}`;
}

export default function SpendingForecast() {
    const report = useReport('/ai/predictions');
    const forecast = report.data;

    return (
        <section aria-labelledby="spending-forecast-heading" className="min-w-0 space-y-5 rounded-xl bg-white p-5 shadow-sm ring-1 ring-gray-100">
            <div>
                <h2 id="spending-forecast-heading" className="text-lg font-bold text-gray-900">Next month’s spending forecast</h2>
                <p className="mt-1 text-sm text-gray-600">Based on the last three complete months, with more weight on recent spending.</p>
            </div>
            <ReportState report={report} loadingText="Loading spending forecast…">
                {forecast && (
                    <>
                        {forecast.status === 'ready' ? (
                            <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg bg-primary/10 p-4">
                                <div className="min-w-0">
                                    <p className="text-sm font-medium text-gray-700">{formatReportMonth(forecast.targetMonth)} estimate</p>
                                    <p className="mt-1 break-words text-2xl font-bold tabular-nums text-gray-900">{formatINR(forecast.forecastPaise)}</p>
                                </div>
                                <span className={cn('rounded-full px-3 py-1 text-xs font-semibold capitalize', confidenceTones[forecast.confidence])}>
                                    {forecast.confidence} confidence
                                </span>
                            </div>
                        ) : (
                            <p className="rounded-lg bg-gray-50 p-4 text-sm text-gray-700">
                                Record at least one expense in each of the last three complete months to get a forecast for {formatReportMonth(forecast.targetMonth)}.
                            </p>
                        )}

                        <div className="space-y-2">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                                <h3 className="text-sm font-semibold text-gray-900">Recorded spending history</h3>
                                {forecast.trend && (
                                    <p className="text-sm text-gray-700">
                                        <Trend trend={forecast.trend} /> from the oldest to the latest month
                                    </p>
                                )}
                            </div>
                            <dl className="grid gap-2 sm:grid-cols-3">
                                {forecast.history.map(({ month, paise }) => (
                                    <div key={month} className="min-w-0 rounded-lg border border-gray-200 p-3">
                                        <dt className="text-sm text-gray-600">{formatReportMonth(month)}</dt>
                                        <dd className="mt-1 break-words text-sm font-semibold tabular-nums text-gray-900">
                                            {paise === null ? 'No expenses recorded' : formatINR(paise)}
                                        </dd>
                                    </div>
                                ))}
                            </dl>
                        </div>

                        {forecast.status === 'ready' && (
                            <div className="space-y-2">
                                <h3 className="text-sm font-semibold text-gray-900">Spending by category</h3>
                                <div tabIndex={0} role="region" aria-label="Spending forecast by category"
                                    className="max-w-full overflow-x-auto rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-primary/30">
                                    <table className="w-full min-w-[42rem] text-left text-sm">
                                        <thead className="bg-gray-50 text-xs font-semibold text-gray-600">
                                            <tr>
                                                <th scope="col" className="px-3 py-3">Category</th>
                                                {forecast.history.map(({ month }) => (
                                                    <th key={month} scope="col" className="whitespace-nowrap px-3 py-3 text-right">{formatReportMonth(month)}</th>
                                                ))}
                                                <th scope="col" className="whitespace-nowrap px-3 py-3 text-right">Next month</th>
                                                <th scope="col" className="whitespace-nowrap px-3 py-3">Trend</th>
                                                <th scope="col" className="px-3 py-3">Confidence</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100 text-gray-700">
                                            {forecast.categories.map((category) => (
                                                <tr key={category.categoryId ?? 'uncategorized'}>
                                                    <th scope="row" className="max-w-44 break-words px-3 py-2.5 font-medium text-gray-900">{category.name}</th>
                                                    {category.history.map(({ month, paise }) => (
                                                        <td key={month} className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">{formatINR(paise)}</td>
                                                    ))}
                                                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums text-gray-900">{formatINR(category.forecastPaise)}</td>
                                                    <td className="whitespace-nowrap px-3 py-2.5"><Trend trend={category.trend} /></td>
                                                    <td className="px-3 py-2.5 capitalize">{category.confidence}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                <p className="text-xs text-gray-600">Confidence reflects how consistent recorded spending was across the three months.</p>
                            </div>
                        )}
                    </>
                )}
            </ReportState>
        </section>
    );
}
