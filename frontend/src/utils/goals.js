export const goalColors = {
    green: { name: 'Green', fill: 'bg-primary' },
    blue: { name: 'Blue', fill: 'bg-blue-500' },
    yellow: { name: 'Yellow', fill: 'bg-yellow-500' },
    purple: { name: 'Purple', fill: 'bg-purple-500' },
    red: { name: 'Red', fill: 'bg-red-500' },
};

const deadlineFormat = new Intl.DateTimeFormat('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

export function formatGoalDeadline(deadline) {
    return deadlineFormat.format(new Date(deadline));
}
