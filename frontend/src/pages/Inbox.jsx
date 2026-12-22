import { useState } from 'react';
import { BellRing, Check, Target, Trash2 } from 'lucide-react';
import MainLayout from '../layout/MainLayout';
import { ReportState } from '../components/dashboard/ReportPanel';
import { useNotifications } from '../context/NotificationsContext';
import { useReport } from '../hooks/useReport';
import { cn } from '../lib/utils';
import api, { getApiErrorMessage } from '../services/api';

const PAGE_SIZE = 10;
const dateTime = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
const buttonClass = 'rounded-md px-3 py-1.5 text-sm font-semibold disabled:opacity-50';
const pageButton = cn(buttonClass, 'border border-gray-200 text-gray-700 hover:bg-gray-50');

export default function Inbox() {
    const [page, setPage] = useState(1);
    const [confirmId, setConfirmId] = useState(null);
    const [pending, setPending] = useState(false);
    const [actionError, setActionError] = useState('');
    const { unreadCount, refreshUnread } = useNotifications();
    const report = useReport('/notifications?page=' + page + '&limit=' + PAGE_SIZE);
    const { items = [], total = 0 } = report.data ?? {};

    async function applyChange(request, moveToPreviousPage = false) {
        setPending(true);
        setActionError('');
        try {
            await request();
            setConfirmId(null);
            if (moveToPreviousPage) setPage((current) => current - 1);
            else report.retry();
            refreshUnread();
        } catch (error) {
            setActionError(getApiErrorMessage(error, 'Could not update notifications. Please try again.'));
        } finally {
            setPending(false);
        }
    }

    function changePage(next) {
        setConfirmId(null);
        setActionError('');
        setPage(next);
    }

    return (
        <MainLayout title="Notifications">
            <section className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 p-4">
                    <p className="text-sm font-semibold text-gray-700" aria-live="polite">
                        {unreadCount === null ? 'Alerts' : unreadCount + ' unread'}
                    </p>
                    <button type="button" disabled={pending || !unreadCount}
                        onClick={() => applyChange(() => api.patch('/notifications/read-all'))}
                        className={cn(buttonClass, 'text-primary hover:bg-primary/10')}>
                        Mark all as read
                    </button>
                </div>
                {actionError && <p role="alert" className="px-4 pt-4 text-sm text-red-600">{actionError}</p>}
                <ReportState report={report} loadingText="Loading notifications...">
                    {items.length ? (
                        <ul className="divide-y divide-gray-100">
                            {items.map((item) => {
                                const Icon = item.type === 'goal_completed' ? Target : BellRing;
                                const confirming = item.id === confirmId;
                                return (
                                    <li key={item.id} className={cn('flex flex-wrap items-start gap-3 p-4 sm:flex-nowrap', !item.isRead && 'bg-primary/5')}>
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                                            <Icon aria-hidden="true" className="h-5 w-5" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                                <h2 className={cn('break-words text-sm text-gray-900', item.isRead ? 'font-medium' : 'font-bold')}>{item.title}</h2>
                                                {!item.isRead && <span className="text-xs font-medium text-primary">Unread</span>}
                                            </div>
                                            <p className="mt-1 break-words text-sm text-gray-600">{item.message}</p>
                                            <time dateTime={item.createdAt} className="mt-1 block text-xs text-gray-500">{dateTime.format(new Date(item.createdAt))}</time>
                                            {confirming && (
                                                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                                                    <span>Delete this notification?</span>
                                                    <button type="button" disabled={pending} onClick={() => setConfirmId(null)}
                                                        className={pageButton}>Cancel</button>
                                                    <button type="button" disabled={pending} onClick={() => applyChange(
                                                        () => api.delete('/notifications/' + item.id), page > 1 && items.length === 1,
                                                    )} className={cn(buttonClass, 'bg-red-600 text-white hover:bg-red-700')}>Confirm delete</button>
                                                </div>
                                            )}
                                        </div>
                                        <div className="flex gap-1">
                                            {!item.isRead && (
                                                <button type="button" disabled={pending} aria-label={'Mark as read: ' + item.title} title="Mark as read"
                                                    onClick={() => applyChange(() => api.patch('/notifications/' + item.id + '/read'))}
                                                    className={cn(buttonClass, 'text-primary hover:bg-primary/10')}>
                                                    <Check aria-hidden="true" className="h-4 w-4" />
                                                </button>
                                            )}
                                            <button type="button" disabled={pending || confirming} aria-label={'Delete notification: ' + item.title} title="Delete notification"
                                                onClick={() => { setConfirmId(item.id); setActionError(''); }}
                                                className={cn(buttonClass, 'text-gray-500 hover:bg-red-50 hover:text-red-700')}>
                                                <Trash2 aria-hidden="true" className="h-4 w-4" />
                                            </button>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    ) : (
                        <p className="p-10 text-center text-sm text-gray-500">
                            {total > 0 ? 'No notifications on this page.' : 'No notifications yet.'}
                        </p>
                    )}
                    {(total > PAGE_SIZE || page > 1) && (
                        <nav aria-label="Notification pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 p-4">
                            <span className="text-sm text-gray-600">Page {page}</span>
                            <div className="flex gap-2">
                                <button type="button" disabled={pending || page <= 1} onClick={() => changePage(page - 1)} className={pageButton}>Previous</button>
                                <button type="button" disabled={pending || page * PAGE_SIZE >= total} onClick={() => changePage(page + 1)} className={pageButton}>Next</button>
                            </div>
                        </nav>
                    )}
                </ReportState>
            </section>
        </MainLayout>
    );
}
