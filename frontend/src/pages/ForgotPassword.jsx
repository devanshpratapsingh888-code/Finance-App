import { useState } from 'react';
import { Link } from 'react-router-dom';
import AuthLayout from '../components/auth/AuthLayout';
import api, { getApiErrorMessage } from '../services/api';

export default function ForgotPassword() {
    const [pending, setPending] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');

    async function submit(event) {
        event.preventDefault();
        if (pending) return;
        const email = new FormData(event.currentTarget).get('email');
        setPending(true);
        setError('');
        try {
            const { data } = await api.post('/auth/forgot-password', { email });
            setMessage(data.message);
        } catch (requestError) {
            setError(getApiErrorMessage(requestError, 'Could not request a reset link. Try again.'));
        } finally {
            setPending(false);
        }
    }

    return (
        <AuthLayout title="Forgot password?" description="Enter the email address you use to sign in.">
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
                        {pending ? 'Requesting link...' : 'Send reset link'}
                    </button>
                </form>
            )}
            <p className="text-center text-sm">
                <Link to="/login" className="font-medium text-primary hover:underline">Back to sign in</Link>
            </p>
        </AuthLayout>
    );
}
