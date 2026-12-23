import { Link } from 'react-router-dom';
import { ArrowRight, Target } from 'lucide-react';
import { useReport } from '../../hooks/useReport';
import { formatINR } from '../../utils/money';
import GoalProgress from './GoalProgress';
import { EmptyState, ReportState } from './ReportPanel';

export default function SavingPlans() {
    const report = useReport('/goals');
    const goals = report.data?.goals ?? [];

    return (
        <section className="surface p-4 sm:p-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h2 className="section-title">Savings goals</h2>
                <Link to="/goals" className="ui-button ui-quiet px-2.5">View goals <ArrowRight aria-hidden="true" className="h-4 w-4" /></Link>
            </div>
            <ReportState report={report} loadingText="Loading goals...">
                {goals.length ? (
                    <ul className="divide-y divide-[#e8eee6]">
                        {goals.slice(0, 3).map((goal) => (
                            <li key={goal.id} className="space-y-2 py-3 text-sm">
                                <div className="flex flex-wrap justify-between gap-x-2 gap-y-1">
                                    <span className="min-w-0 break-words font-semibold text-gray-700">{goal.title}</span>
                                    <span className="break-words font-semibold tabular-nums text-text-primary">{formatINR(goal.currentAmount)}</span>
                                </div>
                                <GoalProgress goal={goal} />
                                <p className="text-right text-xs text-gray-500">Target {formatINR(goal.targetAmount)}</p>
                            </li>
                        ))}
                    </ul>
                ) : <EmptyState icon={Target} title="No savings goals yet" description="Set a target to start tracking your progress." />}
            </ReportState>
        </section>
    );
}
