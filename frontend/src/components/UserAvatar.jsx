import { cn } from '../lib/utils';

export default function UserAvatar({ name, className }) {
    const [firstCharacter = '?'] = (name ?? '').trim();

    return (
        <span aria-hidden="true" className={cn('inline-flex shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary', className)}>
            {firstCharacter.toLocaleUpperCase()}
        </span>
    );
}
