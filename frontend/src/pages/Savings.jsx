import { useState } from 'react';
import { Plus, Target } from 'lucide-react';
import toast from 'react-hot-toast';
import MainLayout from '../layout/MainLayout';
import SavingsModal from '../components/dashboard/SavingsModal';
import GoalProgress from '../components/dashboard/GoalProgress';
import { EmptyState, ReportState } from '../components/dashboard/ReportPanel';
import { useReport } from '../hooks/useReport';
import { useNotifications } from '../context/NotificationsContext';
import api from '../services/api';
import { formatINR } from '../utils/money';
import { formatGoalDeadline } from '../utils/goals';

export default function Savings() {
    const { refreshUnread } = useNotifications();
    const report = useReport('/goals');
    const [modal, setModal] = useState(null);
    const goals = report.data?.goals ?? [];

    async function saveGoal(fields) {
        const { type, goal } = modal;
        if (type === 'create') {
            await api.post('/goals', fields);
            toast.success('Goal created');
        } else if (type === 'edit') {
            await api.put('/goals/' + goal.id, fields);
            toast.success('Goal updated');
            refreshUnread();
        } else if (type === 'add') {
            await api.post('/goals/' + goal.id + '/add-funds', fields);
            toast.success('Funds added');
            refreshUnread();
        } else if (type === 'delete') {
            await api.delete('/goals/' + goal.id);
            toast.success('Goal deleted');
        }
        setModal(null);
        report.retry();
    }

    return (
        <MainLayout title="Goals" actions={(
            <button type="button" onClick={() => setModal({ type: 'create' })} className="ui-button ui-primary">
                <Plus aria-hidden="true" className="h-4 w-4" /> Create goal
            </button>
        )}>
            <ReportState report={report} loadingText="Loading goals...">
                {goals.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {goals.map((goal) => (
                        <article key={goal.id} className="surface flex flex-col justify-between p-5">
                            <div>
                                <div className="mb-4 flex items-center justify-between">
                                    <div className="rounded-lg bg-primary/10 p-2 text-primary">
                                        <Target aria-hidden="true" className="h-6 w-6" />
                                    </div>
                                    {goal.status === 'completed' && (
                                        <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-green-700">Completed</span>
                                    )}
                                </div>
                                <h2 className="section-title break-words">{goal.title}</h2>
                                <p className="text-sm text-gray-500">Target {formatINR(goal.targetAmount)}</p>
                                {goal.deadline && <p className="mt-1 text-sm text-gray-500">Due {formatGoalDeadline(goal.deadline)}</p>}
                            </div>

                            <div className="mt-5">
                                <p className="break-words text-2xl font-semibold tracking-tight tabular-nums text-text-primary">{formatINR(goal.currentAmount)} <span className="text-sm font-normal text-text-secondary">saved</span></p>
                                <GoalProgress goal={goal} className="mt-3" showPercentage />
                                <div className="mt-4 flex flex-wrap gap-2">
                                    <button type="button" onClick={() => setModal({ type: 'details', goal })}
                                        className="ui-button ui-secondary flex-1">
                                        View Details
                                    </button>
                                    <button type="button" onClick={() => setModal({ type: 'add', goal })}
                                        className="ui-button ui-primary flex-1">
                                        Add Funds
                                    </button>
                                </div>
                            </div>
                        </article>
                    ))}
                </div> : <EmptyState icon={Target} title="No savings goals yet" description="Create a goal with a target amount, then add funds as you save." />}
            </ReportState>

            {modal && (
                <SavingsModal key={modal.type} {...modal} onClose={() => setModal(null)} onSave={saveGoal}
                    onChangeMode={(type) => setModal({ type, goal: modal.goal })} />
            )}
        </MainLayout>
    );
}
