import { ArrowRight, ChartPie, PiggyBank, Receipt } from 'lucide-react';
import { Link } from 'react-router-dom';
import Brand from '../components/Brand';
import { useAuth } from '../context/AuthContext';

const features = [
    { title: 'Track transactions', detail: 'Log income and expenses, categorize them, and import or export CSV files.', icon: Receipt },
    { title: 'Stay within budget', detail: 'Set recurring limits and get alerts as your spending approaches them.', icon: ChartPie },
    { title: 'Save toward goals', detail: 'Set a target, add funds, and see your progress alongside your cashflow.', icon: PiggyBank },
];

function FeaturePanel() {
    return (
        <ul aria-label="FinTrack features" className="min-w-0 divide-y divide-green-900/10 rounded-[1.75rem] border border-green-900/10 bg-white px-5 py-2 shadow-[0_24px_64px_-32px_rgba(20,83,45,0.38)] sm:px-7">
            {features.map(({ title, detail, icon }) => {
                const Icon = icon;
                return (
                    <li key={title} className="flex items-start gap-4 py-5 sm:py-6">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-green-50 text-primary-hover">
                            <Icon aria-hidden="true" className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                            <h2 className="font-semibold text-gray-900">{title}</h2>
                            <p className="mt-1 text-sm leading-6 text-gray-600">{detail}</p>
                        </div>
                    </li>
                );
            })}
        </ul>
    );
}

export default function Landing() {
    const { currentUser } = useAuth();

    return (
        <div className="min-h-dvh bg-[#f6faf6]">
            <header className="border-b border-green-900/10">
                <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-8">
                    <Link to="/"><Brand /></Link>
                    <Link to={currentUser ? '/dashboard' : '/login'}
                        className="rounded-lg border border-green-900/15 bg-white px-4 py-2 text-sm font-semibold text-green-950 hover:bg-green-50">
                        {currentUser ? 'Dashboard' : 'Sign in'}
                    </Link>
                </div>
            </header>
            <main>
                <section className="mx-auto grid max-w-6xl items-center gap-9 px-4 py-12 sm:gap-12 sm:px-8 sm:py-16 lg:grid-cols-2 lg:py-24">
                    <div className="min-w-0">
                        <h1 className="text-[2.75rem] font-bold leading-[1.06] tracking-[-0.045em] text-[#122e22] sm:text-6xl lg:text-[4rem]">
                            Know where your money goes.
                        </h1>
                        <p className="mt-5 max-w-md text-base leading-7 text-gray-600 sm:text-lg">
                            Track spending in rupees, set budgets, and see what you’re putting away for your next goal.
                        </p>
                        <Link to={currentUser ? '/dashboard' : '/signup'}
                            className="mt-7 inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary-hover px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-800">
                            {currentUser ? 'Open dashboard' : 'Create an account'} <ArrowRight aria-hidden="true" className="h-4 w-4" />
                        </Link>
                    </div>
                    <FeaturePanel />
                </section>
            </main>
        </div>
    );
}
