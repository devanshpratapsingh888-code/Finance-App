import { createContext, useContext, useEffect, useState } from 'react';
import api, { getApiErrorMessage, logoutSession, resetApiSession, subscribeToSessionExpiration } from '../services/api';

const AuthContext = createContext(null);
const pendingSession = { currentUser: null, loading: true, error: '' };
const anonymousSession = { currentUser: null, loading: false, error: '' };

// Keep the existing hook import alongside its provider.
// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
    const [{ currentUser, loading, error }, setSession] = useState(pendingSession);
    const [sessionCheck, setSessionCheck] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        const unsubscribe = subscribeToSessionExpiration(() => setSession(anonymousSession));

        api.get('/auth/me', { signal: controller.signal }).then(({ data }) => {
            if (!controller.signal.aborted) setSession({ ...anonymousSession, currentUser: data.user });
        }).catch((requestError) => {
            if (controller.signal.aborted) return;

            const message = requestError.response?.status === 401
                ? ''
                : getApiErrorMessage(requestError, 'Could not check your session. Please try again.');
            setSession({ ...anonymousSession, error: message });
        });

        return () => {
            controller.abort();
            unsubscribe();
        };
    }, [sessionCheck]);

    async function authenticate(path, credentials) {
        const { data } = await api.post(path, credentials);
        resetApiSession();
        setSession({ ...anonymousSession, currentUser: data.user });
    }

    async function logout() {
        await logoutSession();
        setSession(anonymousSession);
    }

    function updateCurrentUser(user) {
        setSession((current) => current.currentUser?.id === user.id ? { ...current, currentUser: user } : current);
    }

    function endSession() {
        resetApiSession();
        setSession(anonymousSession);
    }

    function retrySession() {
        setSession(pendingSession);
        setSessionCheck((count) => count + 1);
    }

    const value = {
        currentUser,
        loading,
        error,
        retrySession,
        updateCurrentUser,
        endSession,
        login: (email, password) => authenticate('/auth/login', { email, password }),
        verifyRegistration: (token, name, password) => authenticate('/auth/verify-email', { token, name, password }),
        logout,
    };

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
