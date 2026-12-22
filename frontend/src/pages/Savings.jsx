import { useState } from 'react';
import { Plus, Target } from 'lucide-react';
import toast from 'react-hot-toast';
import MainLayout from '../layout/MainLayout';
import SavingsModal from '../components/dashboard/SavingsModal';
import GoalProgress from '../components/dashboard/GoalProgress';
import { ReportState } from '../components/dashboard/ReportPanel';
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
        <MainLayout title="Goals">
            <ReportState report={report} loadingText="Loading goals...">
                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                    <button type="button" onClick={() => setModal({ type: 'create' })}
                        className="flex min-h-64 flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-200 bg-gray-50 transition-colors hover:border-primary hover:bg-primary/5">
                        <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-white shadow-sm">
                            <Plus aria-hidden="true" className="h-8 w-8 text-primary" />
                        </span>
                        <span className="font-semibold text-gray-900">Create New Goal</span>
                    </button>

                    {goals.map((goal) => (
                        <article key={goal.id} className="flex min-w-0 flex-col justify-between rounded-xl border border-gray-100 bg-white p-6 shadow-sm transition-shadow hover:shadow-md">
                            <div>
                                <div className="mb-4 flex items-center justify-between">
                                    <div className="rounded-lg bg-primary/10 p-2 text-primary">
                                        <Target aria-hidden="true" className="h-6 w-6" />
                                    </div>
                                    {goal.status === 'completed' && (
                                        <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-green-700">Completed</span>
                                    )}
                                </div>
                                <h2 className="break-words text-lg font-bold text-gray-900">{goal.title}</h2>
                                <p className="text-sm text-gray-500">Target {formatINR(goal.targetAmount)}</p>
                                {goal.deadline && <p className="mt-1 text-sm text-gray-500">Due {formatGoalDeadline(goal.deadline)}</p>}
                            </div>

                            <div className="mt-5">
                                <p className="break-words text-2xl font-bold text-gray-900">{formatINR(goal.currentAmount)} <span className="text-sm font-normal text-gray-500">saved</span></p>
                                <GoalProgress goal={goal} className="mt-3" showPercentage />
                                <div className="mt-4 flex flex-wrap gap-2">
                                    <button type="button" onClick={() => setModal({ type: 'details', goal })}
                                        className="flex-1 whitespace-nowrap rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50">
                                        View Details
                                    </button>
                                    <button type="button" onClick={() => setModal({ type: 'add', goal })}
                                        className="flex-1 whitespace-nowrap rounded-lg bg-primary px-3 py-2 text-sm font-medium text-white hover:bg-primary-hover">
                                        Add Funds
                                    </button>
                                </div>
                            </div>
                        </article>
                    ))}
                </div>
            </ReportState>

            {modal && (
                <SavingsModal key={modal.type} {...modal} onClose={() => setModal(null)} onSave={saveGoal}
                    onChangeMode={(type) => setModal({ type, goal: modal.goal })} />
            )}
        </MainLayout>
    );
}
