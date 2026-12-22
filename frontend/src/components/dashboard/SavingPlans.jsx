import { Link } from 'react-router-dom';
import { useReport } from '../../hooks/useReport';
import { formatINR } from '../../utils/money';
import GoalProgress from './GoalProgress';
import { ReportState } from './ReportPanel';

export default function SavingPlans() {
    const report = useReport('/goals');
    const goals = report.data?.goals ?? [];

    return (
        <section className="min-w-0 rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
            <div className="mb-5 flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-gray-900">Savings Goals</h2>
                <Link to="/goals" className="shrink-0 text-sm font-semibold text-primary hover:underline">View goals</Link>
            </div>
            <ReportState report={report} loadingText="Loading goals...">
                {goals.length ? (
                    <ul className="space-y-5">
                        {goals.slice(0, 3).map((goal) => (
                            <li key={goal.id} className="space-y-2 text-sm">
                                <div className="flex flex-wrap justify-between gap-x-2 gap-y-1">
                                    <span className="min-w-0 break-words font-semibold text-gray-700">{goal.title}</span>
                                    <span className="font-bold text-gray-900">{formatINR(goal.currentAmount)}</span>
                                </div>
                                <GoalProgress goal={goal} />
                                <p className="text-right text-xs text-gray-500">Target {formatINR(goal.targetAmount)}</p>
                            </li>
                        ))}
                    </ul>
                ) : <p className="text-sm text-gray-500">No savings goals yet.</p>}
            </ReportState>
        </section>
    );
}
