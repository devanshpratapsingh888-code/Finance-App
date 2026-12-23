import { useId, useState } from 'react';
import { Download } from 'lucide-react';
import toast from 'react-hot-toast';
import CategorySettings from '../components/CategorySettings';
import MainLayout from '../layout/MainLayout';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/utils';
import api, { getApiErrorMessage } from '../services/api';

const sectionClass = 'rounded-xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6';
const fieldClass = 'block space-y-1 text-sm font-medium text-gray-700';
const inputClass = 'w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary/20';
const buttonClass = 'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-60';
const primaryButton = cn(buttonClass, 'bg-primary text-white hover:bg-primary-hover');
const dangerButton = cn(buttonClass, 'bg-red-600 text-white hover:bg-red-700');
const secondaryButton = cn(buttonClass, 'border border-gray-200 text-gray-700 hover:bg-gray-50');
const currencyOptions = Intl.supportedValuesOf?.('currency') ?? [];
const timezoneOptions = [...new Set(['Asia/Kolkata', 'UTC', ...(Intl.supportedValuesOf?.('timeZone') ?? [])])].sort();

function useSettingsAction(fallback) {
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');

    async function run(action) {
        if (pending) return;
        setError('');
        setPending(true);
        try {
            await action();
        } catch (requestError) {
            setError(getApiErrorMessage(requestError, fallback));
        } finally {
            setPending(false);
        }
    }

    return { pending, error, run, clearError: () => setError('') };
}

function ActionError({ message }) {
    return message && <p role="alert" className="mt-3 text-sm text-red-700">{message}</p>;
}

function ProfileSettings({ user, onUpdate }) {
    const [name, setName] = useState(user.name);
    const [currency, setCurrency] = useState(user.currency);
    const [timezone, setTimezone] = useState(user.timezone);
    const [aiConsent, setAiConsent] = useState(user.aiConsent === true);
    const [monthlyConsent, setMonthlyConsent] = useState(user.monthlySummaryConsent === true);
    const currencyList = useId();
    const timezoneList = useId();
    const currencyHelp = useId();
    const aiHelp = useId();
    const monthlyHelp = useId();
    const action = useSettingsAction('Could not save your profile.');

    function submit(event) {
        event.preventDefault();
        void action.run(async () => {
            const { data } = await api.put('/users/me', { name, currency, timezone, aiConsent, monthlySummaryConsent: monthlyConsent });
            onUpdate(data.user);
            setName(data.user.name);
            setCurrency(data.user.currency);
            setTimezone(data.user.timezone);
            setAiConsent(data.user.aiConsent === true);
            setMonthlyConsent(data.user.monthlySummaryConsent === true);
            toast.success('Settings saved');
        });
    }

    return (
        <section className={sectionClass}>
            <h2 className="text-lg font-bold text-gray-900">Profile</h2>
            <form className="mt-4" onSubmit={submit} aria-busy={action.pending}>
                <fieldset disabled={action.pending} className="grid gap-4 sm:grid-cols-2">
                    <label className={fieldClass}>
                        <span>Name</span>
                        <input autoComplete="name" required maxLength={60} value={name} onChange={(event) => setName(event.target.value)} className={inputClass} />
                    </label>
                    <label className={fieldClass}>
                        <span>Email address</span>
                        <input type="email" readOnly value={user.email} className={inputClass} />
                    </label>
                    <label className={fieldClass}>
                        <span>Currency label</span>
                        <input list={currencyList} required maxLength={3} value={currency} onChange={(event) => setCurrency(event.target.value)}
                            aria-describedby={currencyHelp} className={cn(inputClass, 'uppercase')} />
                        <datalist id={currencyList}>{currencyOptions.map((code) => <option key={code} value={code} />)}</datalist>
                    </label>
                    <label className={fieldClass}>
                        <span>Timezone</span>
                        <input list={timezoneList} required maxLength={64} value={timezone} onChange={(event) => setTimezone(event.target.value)} className={inputClass} />
                        <datalist id={timezoneList}>{timezoneOptions.map((zone) => <option key={zone} value={zone} />)}</datalist>
                    </label>
                    <div className="space-y-1 sm:col-span-2">
                        <label className="flex items-start gap-2 text-sm font-medium text-gray-700">
                            <input type="checkbox" checked={aiConsent} onChange={(event) => {
                                setAiConsent(event.target.checked);
                                if (!event.target.checked) setMonthlyConsent(false);
                            }}
                                aria-describedby={aiHelp} className="mt-0.5 h-4 w-4 shrink-0 accent-primary" />
                            <span>Allow AI summaries and Assistant explanations</span>
                        </label>
                        <p id={aiHelp} className="text-sm text-gray-600">
                            FinTrack sends the month and your combined income and expense totals to Cloudflare Workers AI for Analytics summaries.
                            Assistant sends only a short description of calculated results. Your chat questions
                            and history stay in FinTrack. Uncheck this box and save to turn AI off.
                        </p>
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                        <label className="flex items-start gap-2 text-sm font-medium text-gray-700">
                            <input type="checkbox" checked={monthlyConsent} disabled={!aiConsent}
                                onChange={(event) => setMonthlyConsent(event.target.checked)}
                                aria-describedby={monthlyHelp} className="mt-0.5 h-4 w-4 shrink-0 accent-primary" />
                            <span>Generate an automatic monthly summary</span>
                        </label>
                        <p id={monthlyHelp} className="text-sm text-gray-600">
                            FinTrack can send the completed month and its combined income and expense totals to Cloudflare Workers AI to explain your saved summary.
                        </p>
                    </div>
                </fieldset>
                <p id={currencyHelp} className="mt-3 text-sm text-gray-600">
                    Changing the currency label does not convert amounts. FinTrack stores amounts in paise and shows them in INR.
                </p>
                <ActionError message={action.error} />
                <button type="submit" disabled={action.pending} className={cn(primaryButton, 'mt-4')}>
                    {action.pending ? 'Saving...' : 'Save Profile'}
                </button>
            </form>
        </section>
    );
}

function PasswordSettings({ endSession }) {
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const action = useSettingsAction('Could not change your password.');

    function submit(event) {
        event.preventDefault();
        void action.run(async () => {
            await api.put('/users/me/password', { currentPassword, newPassword });
            toast.success('Password changed. Sign in with your new password.');
            endSession();
        });
    }

    return (
        <section className={sectionClass}>
            <h2 className="text-lg font-bold text-gray-900">Change Password</h2>
            <p className="mt-1 text-sm text-gray-600">Changing your password signs you out everywhere.</p>
            <form className="mt-4" onSubmit={submit} aria-busy={action.pending}>
                <fieldset disabled={action.pending} className="grid gap-4 sm:grid-cols-2">
                    <label className={fieldClass}>
                        <span>Current password</span>
                        <input type="password" autoComplete="current-password" required className={inputClass}
                            value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
                    </label>
                    <label className={fieldClass}>
                        <span>New password</span>
                        <input type="password" autoComplete="new-password" required minLength={8} className={inputClass}
                            value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
                    </label>
                </fieldset>
                <ActionError message={action.error} />
                <button type="submit" disabled={action.pending} className={cn(primaryButton, 'mt-4')}>
                    {action.pending ? 'Changing...' : 'Change Password'}
                </button>
            </form>
        </section>
    );
}

function DataExport() {
    const action = useSettingsAction('Could not export your data.');

    function download() {
        void action.run(async () => {
            const { data } = await api.get('/users/me/export');
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = 'fintrack-export.json';
            document.body.append(link);
            link.click();
            link.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        });
    }

    return (
        <section className={sectionClass}>
            <h2 className="text-lg font-bold text-gray-900">Export Data</h2>
            <p className="mt-1 text-sm text-gray-600">Download your profile and account records as JSON.</p>
            <ActionError message={action.error} />
            <button type="button" disabled={action.pending} onClick={download} className={cn(secondaryButton, 'mt-4')}>
                <Download aria-hidden="true" className="h-4 w-4" />
                {action.pending ? 'Preparing export...' : 'Download JSON'}
            </button>
        </section>
    );
}

function AccountDeletion({ endSession }) {
    const [confirming, setConfirming] = useState(false);
    const [currentPassword, setCurrentPassword] = useState('');
    const warningId = useId();
    const action = useSettingsAction('Could not delete your account.');

    function cancel() {
        setCurrentPassword('');
        setConfirming(false);
        action.clearError();
    }

    function submit(event) {
        event.preventDefault();
        void action.run(async () => {
            await api.delete('/users/me', { data: { currentPassword } });
            toast.success('Your account was deleted.');
            endSession();
        });
    }

    return (
        <section className={cn(sectionClass, 'border-red-200')}>
            <h2 className="text-lg font-bold text-red-700">Delete Account</h2>
            <p id={warningId} className="mt-1 text-sm text-gray-700">
                This permanently deletes your account, transactions, custom categories, budgets, goals, notifications, and Assistant chats.
            </p>
            {confirming ? (
                <form className="mt-4" onSubmit={submit} aria-describedby={warningId} aria-busy={action.pending}>
                    <label className={cn(fieldClass, 'max-w-md')}>
                        <span>Confirm your current password</span>
                        <input type="password" autoComplete="current-password" autoFocus required disabled={action.pending}
                            value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className={inputClass} />
                    </label>
                    <ActionError message={action.error} />
                    <div className="mt-4 flex flex-wrap gap-3">
                        <button type="button" disabled={action.pending} onClick={cancel} className={secondaryButton}>Cancel</button>
                        <button type="submit" disabled={action.pending} className={dangerButton}>
                            {action.pending ? 'Deleting...' : 'Permanently Delete Account'}
                        </button>
                    </div>
                </form>
            ) : (
                <button type="button" onClick={() => setConfirming(true)} className={cn(dangerButton, 'mt-4')}>Delete Account</button>
            )}
        </section>
    );
}

export default function Settings() {
    const { currentUser, updateCurrentUser, endSession } = useAuth();

    return (
        <MainLayout title="Settings">
            <div className="mx-auto max-w-3xl space-y-5">
                <ProfileSettings user={currentUser} onUpdate={updateCurrentUser} />
                <CategorySettings />
                <PasswordSettings endSession={endSession} />
                <DataExport />
                <AccountDeletion endSession={endSession} />
            </div>
        </MainLayout>
    );
}
