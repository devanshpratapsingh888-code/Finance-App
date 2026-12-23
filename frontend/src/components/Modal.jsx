import { useEffect, useRef } from 'react';
import { cn } from '../lib/utils';

export default function Modal({ labelledBy, onDismiss, busy = false, role, className, children }) {
    const ref = useRef(null);

    useEffect(() => {
        const dialog = ref.current;
        dialog.showModal();
        return () => dialog.close();
    }, []);

    function dismissOnBackdrop(event) {
        if (busy || event.target !== event.currentTarget) return;
        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) onDismiss();
    }

    return (
        <dialog ref={ref} role={role} aria-labelledby={labelledBy} aria-busy={busy}
            onCancel={(event) => {
                event.preventDefault();
                if (!busy) onDismiss();
            }}
            onClick={dismissOnBackdrop}
            className={cn('app-dialog m-auto overflow-y-auto overscroll-contain rounded-[1.25rem] border border-[#dbe5db] bg-white text-text-primary shadow-2xl backdrop:bg-[#10291c]/55 backdrop:backdrop-blur-[2px]', className)}>
            {children}
        </dialog>
    );
}
