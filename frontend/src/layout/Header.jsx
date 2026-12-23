import { useState, useRef, useEffect } from 'react';
import { Bell, ChevronDown, Settings, LogOut, Menu } from 'lucide-react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationsContext';
import { getApiErrorMessage } from '../services/api';
import UserAvatar from '../components/UserAvatar';
import Brand from '../components/Brand';

const iconButton = 'grid h-11 w-11 shrink-0 place-items-center rounded-full text-gray-600 hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-primary';

export default function Header({ menuId, menuOpen, onOpenMenu }) {
    const { currentUser, logout } = useAuth();
    const { unreadCount } = useNotifications();
    const [showProfileMenu, setShowProfileMenu] = useState(false);
    const [signingOut, setSigningOut] = useState(false);
    const profileRef = useRef(null);
    const profileButton = useRef(null);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (profileRef.current && !profileRef.current.contains(event.target)) setShowProfileMenu(false);
        };
        document.addEventListener('pointerdown', handleClickOutside);
        return () => document.removeEventListener('pointerdown', handleClickOutside);
    }, []);

    async function handleSignOut() {
        if (signingOut) return;
        setSigningOut(true);
        try {
            await logout();
        } catch (error) {
            toast.error(getApiErrorMessage(error, 'Could not sign out. Please try again.'));
        } finally {
            setSigningOut(false);
        }
    }

    return (
        <header className="sticky top-0 z-30 flex min-h-16 w-full items-center justify-between gap-3 border-b border-[#e3e9e1] bg-white/95 px-3 backdrop-blur-md sm:px-6 lg:justify-end xl:px-9">
            <div className="flex min-w-0 items-center gap-2 lg:hidden">
                <button type="button" onClick={onOpenMenu} aria-label="Open menu" aria-haspopup="dialog"
                    aria-expanded={menuOpen} aria-controls={menuOpen ? menuId : undefined} className={iconButton}>
                    <Menu aria-hidden="true" className="h-5 w-5" />
                </button>
                <Link to="/dashboard" aria-label="FinTrack dashboard"><Brand /></Link>
            </div>

            <div className="flex min-w-0 shrink-0 items-center gap-1 sm:gap-3">
                <Link to="/notifications" onClick={() => setShowProfileMenu(false)}
                    aria-label={unreadCount === null ? 'Notifications' : `Notifications, ${unreadCount} unread`}
                    className={iconButton + ' relative rounded-lg border border-[#e3e9e1]'}>
                    <Bell aria-hidden="true" className="h-5 w-5" />
                    {unreadCount > 0 && (
                        <span aria-hidden="true" className="absolute right-0 top-0 min-w-5 rounded-full bg-red-600 px-1 text-center text-[10px] font-semibold leading-5 text-white ring-2 ring-white">
                            {unreadCount > 99 ? '99+' : unreadCount}
                        </span>
                    )}
                </Link>

                <div className="relative" ref={profileRef} onKeyDown={(event) => {
                    if (showProfileMenu && event.key === 'Escape') {
                        setShowProfileMenu(false);
                        profileButton.current.focus();
                    }
                }}>
                    <button ref={profileButton} type="button" onClick={() => setShowProfileMenu((visible) => !visible)}
                        aria-label={`Account menu for ${currentUser.name}`} aria-expanded={showProfileMenu}
                        className="flex min-h-11 items-center gap-2 rounded-lg border border-transparent px-1 hover:bg-emerald-50 sm:px-2">
                        <UserAvatar name={currentUser.name} className="h-9 w-9 shrink-0 ring-2 ring-white" />
                        <span className="hidden max-w-36 truncate text-sm font-semibold text-text-primary sm:block">{currentUser.name}</span>
                        <ChevronDown aria-hidden="true" className="hidden h-4 w-4 text-text-secondary sm:block" />
                    </button>

                    {showProfileMenu && (
                        <div className="surface absolute right-0 mt-2 w-52 max-w-[calc(100vw-1.5rem)] py-1 shadow-lg">
                            <p className="break-words border-b border-gray-100 px-4 py-3 text-sm font-semibold text-gray-900 sm:hidden">
                                {currentUser.name}
                            </p>
                            <Link to="/settings" onClick={() => setShowProfileMenu(false)}
                                className="flex min-h-11 items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">
                                <Settings aria-hidden="true" className="h-4 w-4 text-gray-500" />
                                Settings
                            </Link>
                            <button type="button" onClick={handleSignOut} disabled={signingOut}
                                className="flex min-h-11 w-full items-center gap-3 border-t border-gray-100 px-4 py-2 text-sm text-red-700 hover:bg-red-50 disabled:opacity-70">
                                <LogOut aria-hidden="true" className="h-4 w-4" />
                                {signingOut ? 'Signing out...' : 'Sign out'}
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </header>
    );
}
