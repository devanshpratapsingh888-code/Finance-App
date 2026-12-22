import { useCallback, useId, useState } from 'react';
import Sidebar, { MobileSidebar } from './Sidebar';
import Header from './Header';

export default function MainLayout({ children, title }) {
    const menuId = useId();
    const [menuOpen, setMenuOpen] = useState(false);
    const closeMenu = useCallback(() => setMenuOpen(false), []);

    return (
        <div className="min-h-dvh bg-background">
            <Sidebar />
            {menuOpen && <MobileSidebar id={menuId} onClose={closeMenu} />}
            <div className="min-w-0 lg:ml-64">
                <Header title={title} menuId={menuId} menuOpen={menuOpen} onOpenMenu={() => setMenuOpen(true)} />
                <main className="min-w-0 p-4 sm:p-6 lg:p-8">
                    {children}
                </main>
            </div>
        </div>
    );
}
