import { cn } from '../../lib/utils';
import { goalColors } from '../../utils/goals';

export default function GoalProgress({ goal, className, showPercentage = false }) {
    const percentage = Math.min(goal.currentAmount / goal.targetAmount * 100, 100);
    const color = goalColors[goal.color] ?? goalColors.green;

    return (
        <div className={className}>
            {showPercentage && (
                <div className="mb-2 flex justify-between text-sm">
                    <span className="text-gray-600">Progress</span>
                    <span className="font-semibold text-gray-900">{Math.floor(percentage)}%</span>
                </div>
            )}
            <div role="progressbar" aria-label={`${goal.title} progress`} aria-valuemin={0} aria-valuemax={100}
                aria-valuenow={percentage} className="h-2.5 overflow-hidden rounded-full bg-gray-100">
                <div className={cn('h-full rounded-full transition-all', color.fill)} style={{ width: `${percentage}%` }} />
            </div>
        </div>
    );
}
