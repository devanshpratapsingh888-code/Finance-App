import { useEffect, useRef } from 'react';
import { BarChart3, Bell, ChartPie, LayoutDashboard, MessageSquare, PiggyBank, Receipt, X } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import Brand from '../components/Brand';
import { cn } from '../lib/utils';

const navItems = [
    { icon: LayoutDashboard, label: 'Dashboard', path: '/dashboard' },
    { icon: Receipt, label: 'Transactions', path: '/transactions' },
    { icon: ChartPie, label: 'Budgets', path: '/budgets' },
    { icon: PiggyBank, label: 'Goals', path: '/goals' },
    { icon: BarChart3, label: 'Analytics', path: '/analytics' },
    { icon: MessageSquare, label: 'Assistant', path: '/assistant' },
    { icon: Bell, label: 'Notifications', path: '/notifications' },
];

function SidebarContent({ onNavigate, onClose }) {
    return (
        <div className="min-h-full px-4 py-5">
            <div className="mb-7 flex items-center justify-between gap-2 px-2">
                <Link to="/dashboard" onClick={onNavigate}><Brand /></Link>
                {onClose && (
                    <button type="button" onClick={onClose} autoFocus aria-label="Close menu"
                        className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-gray-600 hover:bg-gray-100">
                        <X aria-hidden="true" className="h-5 w-5" />
                    </button>
                )}
            </div>
            <nav aria-label="Main navigation" className="space-y-1">
                {navItems.map(({ icon, label, path }) => {
                    const Icon = icon;
                    return (
                        <NavLink key={path} to={path} end onClick={onNavigate}
                            className={({ isActive }) => cn(
                                'flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                                isActive ? 'bg-primary/10 text-primary-hover hover:bg-primary/20' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900',
                            )}>
                            <Icon aria-hidden="true" className="h-5 w-5 shrink-0" />
                            {label}
                        </NavLink>
                    );
                })}
            </nav>
        </div>
    );
}

export function MobileSidebar({ id, onClose }) {
    const ref = useRef(null);

    useEffect(() => {
        const dialog = ref.current;
        const desktop = window.matchMedia('(min-width: 1024px)');
        if (desktop.matches) {
            onClose();
            return;
        }
        const handleResize = (event) => { if (event.matches) onClose(); };
        dialog.showModal();
        desktop.addEventListener('change', handleResize);
        return () => {
            desktop.removeEventListener('change', handleResize);
            dialog.close();
        };
    }, [onClose]);

    return (
        <dialog ref={ref} id={id} aria-label="Navigation menu"
            onCancel={(event) => { event.preventDefault(); onClose(); }}
            onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
            className="mobile-sidebar fixed inset-y-0 left-0 right-auto m-0 h-dvh max-h-none w-72 max-w-[calc(100%-2rem)] overflow-y-auto overscroll-contain border-r border-gray-100 bg-white shadow-2xl backdrop:bg-gray-950/45">
            <SidebarContent onNavigate={onClose} onClose={onClose} />
        </dialog>
    );
}

export default function Sidebar() {
    return (
        <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 overflow-y-auto border-r border-gray-100 bg-white lg:block">
            <SidebarContent />
        </aside>
    );
}
