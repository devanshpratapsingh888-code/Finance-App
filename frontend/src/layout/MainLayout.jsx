import { useCallback, useEffect, useId, useLayoutEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import Sidebar, { MobileSidebar } from './Sidebar';
import Header from './Header';

export default function MainLayout({ children, title, description, actions }) {
    const menuId = useId();
    const { pathname } = useLocation();
    const [menuOpen, setMenuOpen] = useState(false);
    const closeMenu = useCallback(() => setMenuOpen(false), []);

    useLayoutEffect(() => {
        window.scrollTo(0, 0);
    }, [pathname]);

    useEffect(() => {
        document.title = `${title} · FinTrack`;
        return () => { document.title = 'FinTrack'; };
    }, [title]);

    return (
        <div className="min-h-dvh bg-background">
            <a className="skip-link" href="#main-content">Skip to content</a>
            <Sidebar />
            {menuOpen && <MobileSidebar id={menuId} onClose={closeMenu} />}
            <div className="min-w-0 lg:ml-56">
                <Header menuId={menuId} menuOpen={menuOpen} onOpenMenu={() => setMenuOpen(true)} />
                <main id="main-content" tabIndex={-1} aria-labelledby="page-title"
                    className="mx-auto w-full min-w-0 max-w-[96rem] scroll-mt-20 px-4 pb-10 pt-6 focus:outline-none sm:px-6 sm:pt-8 xl:px-9">
                    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 sm:mb-7">
                        <div className="min-w-0">
                            <h1 id="page-title" className="break-words text-[1.875rem] font-semibold leading-[1.1] tracking-[-0.055em] text-text-primary sm:text-[2.375rem]">{title}</h1>
                            {description && <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-text-secondary">{description}</p>}
                        </div>
                        {actions && <div className="flex min-w-0 flex-wrap items-center gap-2">{actions}</div>}
                    </div>
                    {children}
                </main>
            </div>
        </div>
    );
}
