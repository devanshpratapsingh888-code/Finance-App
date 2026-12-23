import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getApiErrorMessage } from '../../services/api';
import AuthLayout from './AuthLayout';

const labelClass = 'mb-1.5 block text-sm font-semibold text-text-primary';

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
                {signUp ? 'Already have an account?' : 'New to FinTrack?'}{' '}
                <Link to={signUp ? '/login' : '/signup'} state={state} className="font-semibold text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary">
                    {signUp ? 'Sign in' : 'Create an account'}
                </Link>
            </>
        }>
            <form className="space-y-4" onSubmit={handleSubmit} aria-busy={submitting}>
                <fieldset disabled={submitting} className="min-w-0 space-y-4">
                    {signUp && (
                        <div>
                            <label htmlFor="auth-name" className={labelClass}>Full name</label>
                            <input id="auth-name" name="name" autoComplete="name" required maxLength={60}
                                className="ui-input" />
                        </div>
                    )}
                    {!signUp && (
                        <div>
                            <label htmlFor="auth-email" className={labelClass}>Email address</label>
                            <input id="auth-email" name="email" type="email" autoComplete="email" required
                                className="ui-input" />
                        </div>
                    )}
                    <div>
                        <label htmlFor="auth-password" className={labelClass}>Password</label>
                        <div className="relative">
                            <input id="auth-password" name="password" type={showPassword ? 'text' : 'password'}
                                autoComplete={signUp ? 'new-password' : 'current-password'} required
                                minLength={signUp ? 8 : undefined} aria-describedby={signUp ? 'auth-password-hint' : undefined}
                                className="ui-input pr-12" />
                            <button type="button" onClick={() => setShowPassword((visible) => !visible)}
                                aria-label={showPassword ? 'Hide password' : 'Show password'}
                                className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-lg text-text-secondary hover:text-primary">
                                {showPassword ? <EyeOff aria-hidden="true" className="h-4 w-4" /> : <Eye aria-hidden="true" className="h-4 w-4" />}
                            </button>
                        </div>
                        {signUp && <p id="auth-password-hint" className="mt-1.5 text-xs text-text-secondary">Use at least 8 characters.</p>}
                    </div>
                </fieldset>

                {!signUp && (
                    <div className="flex justify-end">
                        <Link to="/forgot-password" className="ui-button ui-quiet px-0">Forgot password?</Link>
                    </div>
                )}

                {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

                <button type="submit" disabled={submitting}
                    className="ui-button ui-primary w-full">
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
