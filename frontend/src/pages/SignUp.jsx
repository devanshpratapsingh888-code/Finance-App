import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import AuthForm from '../components/auth/AuthForm';
import AuthLayout from '../components/auth/AuthLayout';
import api, { getApiErrorMessage } from '../services/api';

export default function SignUp() {
    const { hash, pathname } = useLocation();
    const navigate = useNavigate();
    const [token] = useState(() => new URLSearchParams(hash.slice(1)).get('token') ?? '');
    const [pending, setPending] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        if (hash) void navigate(pathname, { replace: true });
    }, [hash, navigate, pathname]);

    async function submit(event) {
        event.preventDefault();
        if (pending) return;
        const email = new FormData(event.currentTarget).get('email');
        setError('');
        setPending(true);
        try {
            const { data } = await api.post('/auth/register', { email });
            setMessage(data.message);
        } catch (requestError) {
            setError(getApiErrorMessage(requestError, 'Could not send the verification link. Try again.'));
        } finally {
            setPending(false);
        }
    }

    if (/^[A-Za-z0-9_-]{43}$/.test(token)) return <AuthForm verificationToken={token} />;

    return (
        <AuthLayout title="Create your account" description="Verify your email to finish signing up.">
            {message ? (
                <p role="status" className="rounded-lg bg-green-50 p-4 text-sm text-green-800">{message}</p>
            ) : (
                <form onSubmit={submit} aria-busy={pending} className="space-y-4">
                    <label className="block space-y-1 text-sm font-medium text-gray-700">
                        <span>Email address</span>
                        <input type="email" name="email" autoComplete="email" maxLength={254} required disabled={pending}
                            className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary" />
                    </label>
                    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
                    <button type="submit" disabled={pending}
                        className="w-full rounded-md bg-primary px-3 py-2 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-70">
                        {pending ? 'Requesting link...' : 'Send verification link'}
                    </button>
                </form>
            )}
            <p className="text-center text-sm">
                <Link to="/login" className="font-medium text-primary hover:underline">Back to sign in</Link>
            </p>
        </AuthLayout>
    );
}
