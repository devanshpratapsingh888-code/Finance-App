import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import AuthLayout from '../components/auth/AuthLayout';
import { useAuth } from '../context/AuthContext';
import api, { getApiErrorMessage } from '../services/api';

const inputClass = 'w-full rounded-md border border-gray-300 bg-white px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary';

export default function ResetPassword() {
    const { hash, pathname } = useLocation();
    const navigate = useNavigate();
    const { endSession } = useAuth();
    const [token] = useState(() => new URLSearchParams(hash.slice(1)).get('token') ?? '');
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');
    const hasToken = /^[A-Za-z0-9_-]{43}$/.test(token);

    useEffect(() => {
        if (hash) void navigate(pathname, { replace: true });
    }, [hash, pathname, navigate]);

    async function submit(event) {
        event.preventDefault();
        if (pending) return;
        const fields = new FormData(event.currentTarget);
        const newPassword = fields.get('password');
        if (newPassword !== fields.get('confirmation')) {
            setError('The passwords do not match.');
            return;
        }

        setPending(true);
        setError('');
        try {
            await api.post('/auth/reset-password', { token, newPassword });
            endSession();
            toast.success('Password reset. Sign in with your new password.');
            void navigate('/login', { replace: true });
        } catch (requestError) {
            setError(getApiErrorMessage(requestError, 'Could not reset your password. Try again.'));
        } finally {
            setPending(false);
        }
    }

    return (
        <AuthLayout title="Reset your password" description={hasToken ? 'Choose a new password for your FinTrack account.' : undefined}>
            {hasToken ? (
                <form onSubmit={submit} aria-busy={pending} className="space-y-4">
                    <fieldset disabled={pending} className="space-y-4">
                        <label className="block space-y-1 text-sm font-medium text-gray-700">
                            <span>New password</span>
                            <input type="password" name="password" autoComplete="new-password" required minLength={8} className={inputClass} />
                        </label>
                        <label className="block space-y-1 text-sm font-medium text-gray-700">
                            <span>Confirm new password</span>
                            <input type="password" name="confirmation" autoComplete="new-password" required minLength={8} className={inputClass} />
                        </label>
                    </fieldset>
                    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
                    <button type="submit" disabled={pending}
                        className="w-full rounded-md bg-primary px-3 py-2 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-70">
                        {pending ? 'Resetting password...' : 'Reset password'}
                    </button>
                </form>
            ) : (
                <p role="alert" className="text-center text-sm text-red-600">Open the link from your email or request a new link.</p>
            )}
            <p className="text-center text-sm">
                <Link to="/forgot-password" className="font-medium text-primary hover:underline">Request a new reset link</Link>
            </p>
        </AuthLayout>
    );
}
