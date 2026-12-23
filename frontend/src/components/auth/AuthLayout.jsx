import { Link } from 'react-router-dom';
import Brand from '../Brand';

export default function AuthLayout({ title, description, children }) {
    return (
        <div className="min-h-dvh bg-[radial-gradient(ellipse_at_top,#e5efe0,#f8faf5_62%)]">
            <header className="mx-auto flex min-h-[4.5rem] max-w-[85rem] items-center px-4 sm:px-8 xl:px-12">
                <Link to="/" aria-label="FinTrack home" className="rounded-lg"><Brand /></Link>
            </header>
            <main className="mx-auto max-w-lg px-4 pb-12 pt-5 sm:px-6 sm:pt-14">
                <div className="surface space-y-6 p-5 sm:p-9">
                    <div>
                        <h1 className="text-[clamp(1.9rem,5vw,2.4rem)] font-semibold leading-tight tracking-[-0.055em] text-text-primary">{title}</h1>
                        {description && <p className="mt-2 text-sm leading-6 text-text-secondary">{description}</p>}
                    </div>
                    {children}
                </div>
            </main>
        </div>
    );
}
