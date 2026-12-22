import axios from 'axios';

const api = axios.create({ baseURL: '/api', withCredentials: true });
const expirationListeners = new Set();
let session = { refresh: {}, closing: false };

export function resetApiSession() {
    session = { refresh: {}, closing: false };
}

export function subscribeToSessionExpiration(listener) {
    expirationListeners.add(listener);
    return () => expirationListeners.delete(listener);
}

export function getApiErrorMessage(error, fallback) {
    const message = error.response?.data?.message;
    return typeof message === 'string' && message ? message : fallback;
}

export async function logoutSession() {
    const currentSession = session;
    currentSession.closing = true;
    try {
        // Let any in-flight rotation finish so logout revokes the latest cookie.
        await currentSession.refresh.promise?.catch(() => {});
        await api.post('/auth/logout');
        resetApiSession();
    } finally {
        currentSession.closing = false;
    }
}

api.interceptors.request.use((config) => {
    config.authSession = session;
    config.refreshAttempt = session.refresh;
    return config;
}, undefined, { synchronous: true });

api.interceptors.response.use(undefined, async (error) => {
    const request = error.config;
    if (error.response?.status !== 401 || !request || request.authRetried ||
        request.authSession !== session || session.closing) throw error;

    const path = new URL(api.getUri(request), 'http://localhost').pathname;
    if (/\/auth\/(login|register|verify-email|refresh|logout|forgot-password|reset-password)\/?$/.test(path)) throw error;

    const currentSession = request.authSession;
    const attempt = request.refreshAttempt;
    // Requests sent together retain the same attempt even if a 401 arrives late.
    attempt.promise ??= api.post('/auth/refresh').catch((refreshError) => {
        if (refreshError.response?.status === 401 && session === currentSession && !session.closing) {
            expirationListeners.forEach((listener) => listener());
        }
        throw refreshError;
    }).finally(() => {
        if (currentSession.refresh === attempt) currentSession.refresh = {};
    });

    await attempt.promise;
    if (session !== currentSession || session.closing) throw error;

    request.authRetried = true;
    return api(request);
});

export default api;
