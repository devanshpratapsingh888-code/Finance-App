import { useEffect, useRef } from 'react';
import { BarChart3, Bell, ChartPie, LayoutDashboard, MessageSquare, PiggyBank, Receipt, Settings, X } from 'lucide-react';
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

function SidebarLink({ item, onNavigate }) {
    const { icon: Icon, label, path } = item;
    return (
        <NavLink to={path} end onClick={onNavigate}
            className={({ isActive }) => cn(
                'relative flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors focus-visible:outline-[#d6f3a8]',
                isActive ? 'bg-[#d6f3a8] font-semibold text-[#153524]' : 'font-medium text-[#d8eadc] hover:bg-white/10 hover:text-white',
            )}>
            <Icon aria-hidden="true" className="h-[18px] w-[18px] shrink-0" />
            {label}
        </NavLink>
    );
}

function SidebarContent({ onNavigate, onClose }) {
    return (
        <div className="flex min-h-full flex-col px-3 py-5 sm:px-4">
            <div className="mb-8 flex min-h-11 items-center justify-between gap-2 px-2">
                <Link to="/dashboard" onClick={onNavigate} className="rounded-lg focus-visible:outline-[#d6f3a8]"><Brand inverse /></Link>
                {onClose && (
                    <button type="button" onClick={onClose} autoFocus aria-label="Close menu"
                        className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-[#d8eadc] hover:bg-white/10 focus-visible:outline-[#d6f3a8]">
                        <X aria-hidden="true" className="h-5 w-5" />
                    </button>
                )}
            </div>
            <nav aria-label="Main navigation" className="flex flex-1 flex-col gap-6">
                <div className="space-y-1">{navItems.map((item) => <SidebarLink key={item.path} item={item} onNavigate={onNavigate} />)}</div>
                <div className="mt-auto border-t border-white/15 pt-3">
                    <SidebarLink item={{ icon: Settings, label: 'Settings', path: '/settings' }} onNavigate={onNavigate} />
                </div>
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
            className="mobile-sidebar fixed inset-y-0 left-0 right-auto m-0 h-dvh max-h-none w-72 max-w-[calc(100%-2rem)] overflow-y-auto overscroll-contain bg-[#153828] text-white shadow-2xl backdrop:bg-gray-950/55">
            <SidebarContent onNavigate={onClose} onClose={onClose} />
        </dialog>
    );
}

export default function Sidebar() {
    return (
        <aside className="fixed inset-y-0 left-0 z-40 hidden w-56 overflow-y-auto bg-[#153828] text-white lg:block">
            <SidebarContent />
        </aside>
    );
}
