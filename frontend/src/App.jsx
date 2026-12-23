import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { NotificationsProvider } from './context/NotificationsContext';
import Landing from './pages/Landing';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Login = lazy(() => import('./pages/Login'));
const SignUp = lazy(() => import('./pages/SignUp'));
const Transactions = lazy(() => import('./pages/Transactions'));
const Budgets = lazy(() => import('./pages/Budgets'));
const Savings = lazy(() => import('./pages/Savings'));
const Inbox = lazy(() => import('./pages/Inbox'));
const Insights = lazy(() => import('./pages/Insights'));
const Assistant = lazy(() => import('./pages/Assistant'));
const Settings = lazy(() => import('./pages/Settings'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));

function PageLoading() {
    return <div role="status" className="flex min-h-screen items-center justify-center">Loading...</div>;
}

function RequireAuth() {
    const { currentUser } = useAuth();
    const { pathname, search, hash } = useLocation();
    if (currentUser) {
        return <NotificationsProvider key={currentUser.id}><Outlet /></NotificationsProvider>;
    }
    return <Navigate to="/login" replace state={{ from: { pathname, search, hash } }} />;
}

function GuestOnly() {
    const { currentUser } = useAuth();
    const { state } = useLocation();
    return currentUser ? <Navigate to={state?.from ?? '/dashboard'} replace /> : <Outlet />;
}

function AwaitSession() {
    const { loading, error, retrySession } = useAuth();
    if (loading) {
        return <PageLoading />;
    }
    if (error) {
        return (
            <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-gray-50 px-4">
                <p role="alert" className="text-center text-sm text-gray-700">{error}</p>
                <button type="button" onClick={retrySession} className="rounded-md bg-primary px-4 py-2 text-sm text-white">
                    Try again
                </button>
            </div>
        );
    }

    return <Outlet />;
}

export default function App() {
    return (
        <Suspense fallback={<PageLoading />}>
            <Routes>
                <Route path="/" element={<Landing />} />
                <Route element={<AwaitSession />}>
                    <Route element={<GuestOnly />}>
                        <Route path="/login" element={<Login />} />
                        <Route path="/signup" element={<SignUp />} />
                    </Route>
                    <Route path="/forgot-password" element={<ForgotPassword />} />
                    <Route path="/reset-password" element={<ResetPassword />} />
                    <Route element={<RequireAuth />}>
                        <Route path="/dashboard" element={<Dashboard />} />
                        <Route path="/transactions" element={<Transactions />} />
                        <Route path="/budgets" element={<Budgets />} />
                        <Route path="/goals" element={<Savings />} />
                        <Route path="/analytics" element={<Insights />} />
                        <Route path="/assistant" element={<Assistant />} />
                        <Route path="/notifications" element={<Inbox />} />
                        <Route path="/settings" element={<Settings />} />
                    </Route>
                </Route>
                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
        </Suspense>
    );
}
