import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getApiErrorMessage } from '../../services/api';
import AuthLayout from './AuthLayout';

const inputClass = 'relative block w-full border-0 px-3 py-1.5 text-gray-900 ring-1 ring-inset ring-gray-300 placeholder:text-gray-400 focus:z-10 focus:ring-2 focus:ring-inset focus:ring-primary sm:text-sm sm:leading-6';

export default function AuthForm({ verificationToken }) {
    const { login, verifyRegistration } = useAuth();
    const signUp = Boolean(verificationToken);
    const { state } = useLocation();
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    async function handleSubmit(event) {
        event.preventDefault();
        if (submitting) return;

        const fields = new FormData(event.currentTarget);
        const email = fields.get('email');
        const password = fields.get('password');
        setError('');
        setSubmitting(true);

        try {
            if (signUp) await verifyRegistration(verificationToken, fields.get('name'), password);
            else await login(email, password);
        } catch (requestError) {
            setError(getApiErrorMessage(requestError, signUp ? 'Could not create your account. Try again.' : 'Could not sign in. Try again.'));
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <AuthLayout title={signUp ? 'Create your account' : 'Sign in to your account'} description={
            <>
                Or{' '}
                <Link to={signUp ? '/login' : '/signup'} state={state} className="font-medium text-primary hover:text-primary/80">
                    {signUp ? 'sign in to your existing account' : 'create a new account'}
                </Link>
            </>
        }>
            <form className="mt-8 space-y-6" onSubmit={handleSubmit} aria-busy={submitting}>
                <fieldset disabled={submitting} className="-space-y-px rounded-md shadow-sm">
                    {signUp && (
                        <div>
                            <label htmlFor="auth-name" className="sr-only">Full Name</label>
                            <input id="auth-name" name="name" autoComplete="name" required maxLength={60}
                                placeholder="Full Name" className={`${inputClass} rounded-t-md`} />
                        </div>
                    )}
                    {!signUp && (
                        <div>
                            <label htmlFor="auth-email" className="sr-only">Email address</label>
                            <input id="auth-email" name="email" type="email" autoComplete="email" required
                                placeholder="Email address" className={`${inputClass} rounded-t-md`} />
                        </div>
                    )}
                    <div className="relative">
                        <label htmlFor="auth-password" className="sr-only">Password</label>
                        <input id="auth-password" name="password" type={showPassword ? 'text' : 'password'}
                            autoComplete={signUp ? 'new-password' : 'current-password'} required
                            minLength={signUp ? 8 : undefined} placeholder="Password"
                            className={`${inputClass} rounded-b-md pr-12`} />
                        <button type="button" onClick={() => setShowPassword((visible) => !visible)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute inset-y-0 right-0 z-20 flex items-center px-3 text-gray-500 hover:text-gray-900 focus-visible:outline-primary">
                            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                    </div>
                </fieldset>

                {!signUp && (
                    <div className="text-right text-sm">
                        <Link to="/forgot-password" className="font-medium text-primary hover:underline">Forgot password?</Link>
                    </div>
                )}

                {error && <p role="alert" className="text-center text-sm text-red-500">{error}</p>}

                <button type="submit" disabled={submitting}
                    className="group relative flex w-full justify-center rounded-md bg-primary px-3 py-2 text-sm font-semibold text-white hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-70">
                    {signUp ? (submitting ? 'Creating account...' : 'Sign up') : (submitting ? 'Signing in...' : 'Sign in')}
                </button>
                {signUp && (
                    <Link to="/signup" reloadDocument className="block text-center text-sm font-medium text-primary">
                        Request a new verification link
                    </Link>
                )}
            </form>
        </AuthLayout>
    );
}
