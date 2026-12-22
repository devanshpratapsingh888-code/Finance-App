import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../services/api';

const NotificationsContext = createContext(null);

// eslint-disable-next-line react-refresh/only-export-components
export const useNotifications = () => useContext(NotificationsContext);

export function NotificationsProvider({ children }) {
    const [unreadCount, setUnreadCount] = useState(null);
    const [revision, setRevision] = useState(0);
    const refreshUnread = useCallback(() => setRevision((current) => current + 1), []);

    useEffect(() => {
        const controller = new AbortController();
        api.get('/notifications/unread-count', { signal: controller.signal }).then(({ data }) => {
            if (!controller.signal.aborted) setUnreadCount(data.unreadCount);
        }).catch(() => {
            if (!controller.signal.aborted) setUnreadCount(null);
        });
        return () => controller.abort();
    }, [revision]);

    useEffect(() => {
        window.addEventListener('focus', refreshUnread);
        return () => window.removeEventListener('focus', refreshUnread);
    }, [refreshUnread]);

    return <NotificationsContext.Provider value={{ unreadCount, refreshUnread }}>{children}</NotificationsContext.Provider>;
}
