import { ArrowRight, ChartPie, PiggyBank, Receipt } from 'lucide-react';
import { Link } from 'react-router-dom';
import Brand from '../components/Brand';
import { useAuth } from '../context/AuthContext';

const features = [
    { title: 'A ledger you can search', detail: 'Log income and expenses, find a purchase by category or date, and preview CSV imports before saving.', icon: Receipt },
    { title: 'Budgets with a heads-up', detail: 'Set weekly, monthly, or yearly limits and get alerts as spending reaches them.', icon: ChartPie },
    { title: 'Progress toward your goals', detail: 'Set a savings target and see how much you’ve put away and what’s left to save.', icon: PiggyBank },
];

export default function Landing() {
    const { currentUser } = useAuth();
    const actionPath = currentUser ? '/dashboard' : '/signup';

    return (
        <div className="min-h-dvh bg-[#f5f7ef] text-text-primary">
            <a href="#landing-content" className="skip-link">Skip to content</a>
            <header className="border-b border-[#dce6d9] bg-[#f9faf5]">
                <div className="mx-auto flex min-h-[4.5rem] max-w-[85rem] items-center justify-between gap-3 px-4 sm:px-8 xl:px-12">
                    <Link to="/" aria-label="FinTrack home" className="rounded-lg"><Brand /></Link>
                    <Link to={currentUser ? '/dashboard' : '/login'} className="ui-button ui-secondary">
                        {currentUser ? 'Dashboard' : 'Sign in'}
                    </Link>
                </div>
            </header>
            <main id="landing-content" tabIndex={-1} className="focus:outline-none">
                <section className="mx-auto grid max-w-[85rem] items-center gap-9 px-4 pb-10 pt-10 sm:gap-12 sm:px-8 sm:pb-14 sm:pt-14 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.25fr)] lg:gap-10 lg:py-[4.5rem] xl:px-12">
                    <div className="min-w-0">
                        <h1 className="max-w-[11ch] text-[clamp(2.75rem,6vw,5.65rem)] font-semibold leading-[0.99] tracking-[-0.075em] text-[#143b28]">
                            Know where your money goes.
                        </h1>
                        <p className="mt-5 max-w-[34ch] text-base leading-7 text-[#465b4d] sm:text-lg sm:leading-8">
                            Track spending in rupees, set budgets, and see what you’re putting away for your next goal.
                        </p>
                        <Link to={actionPath} className="ui-button ui-primary mt-7 gap-3 px-5">
                            {currentUser ? 'Open dashboard' : 'Create an account'} <ArrowRight aria-hidden="true" className="h-4 w-4" />
                        </Link>
                    </div>
                    <figure className="min-w-0 overflow-hidden rounded-[1.35rem] bg-[#163b2a] p-3 text-white sm:rounded-[1.75rem] sm:p-5">
                        <div className="overflow-hidden rounded-lg border border-white/25 bg-[#f5f7f4] shadow-[0_18px_48px_-24px_#071b10] sm:rounded-xl">
                            <img src="/dashboard-preview.webp" width={1440} height={980} fetchPriority="high" decoding="async"
                                className="block h-auto w-full" alt="Example FinTrack dashboard with INR balances, cashflow bars, and spending by category" />
                        </div>
                        <figcaption className="px-1 pb-1 pt-3 text-xs font-medium text-[#e2eedc] sm:px-0">Example dashboard with sample data</figcaption>
                    </figure>
                </section>
                <section aria-label="FinTrack features" className="border-y border-[#dce6d9] bg-[#fbfcf8]">
                    <ul className="mx-auto grid max-w-[85rem] divide-y divide-[#dce6d9] px-4 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:px-8 xl:px-12">
                        {features.map((feature) => {
                            const { title, detail, icon: Icon } = feature;
                            return (
                                <li key={title} className="flex min-w-0 items-start gap-4 py-6 sm:block sm:px-5 sm:py-7 sm:first:pl-0 sm:last:pr-0 lg:flex lg:px-7">
                                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#e5efdf] text-primary">
                                        <Icon aria-hidden="true" className="h-5 w-5" />
                                    </span>
                                    <div className="sm:mt-3 lg:mt-0">
                                        <h2 className="font-semibold tracking-tight text-[#183b29]">{title}</h2>
                                        <p className="mt-1 max-w-[34ch] text-sm leading-6 text-text-secondary">{detail}</p>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </section>
            </main>
        </div>
    );
}
