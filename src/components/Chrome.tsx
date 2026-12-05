import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Icon, type IconName } from './icons';
import { cx } from './ui';
import { subscribeToasts, type Toast } from '../data/notify';
import { useStore } from '../data/store';

const TABS: Array<{ to: string; label: string; icon: IconName }> = [
  { to: '/', label: 'Today', icon: 'today' },
  { to: '/dashboard', label: 'Dashboard', icon: 'chart' },
  { to: '/calendar', label: 'Calendar', icon: 'calendar' },
  { to: '/timetable', label: 'Timetable', icon: 'grid' },
  { to: '/settings', label: 'Settings', icon: 'sliders' },
];

export function BottomNav() {
  return (
    <nav aria-label="Main" className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur-md">
      <ul className="mx-auto flex h-16 max-w-xl">
        {TABS.map((t) => (
          <li key={t.to} className="flex-1">
            <NavLink
              to={t.to}
              end={t.to === '/'}
              className={({ isActive }) =>
                cx('flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors', isActive ? 'text-accent' : 'text-muted hover:text-fg')
              }
            >
              <Icon name={t.icon} size={22} />
              {t.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

/** Small "offline – will sync" / "syncing" indicator. */
export function SyncIndicator() {
  const online = useOnline();
  const { hasPendingWrites } = useStore();
  if (online && !hasPendingWrites) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+0.5rem)] z-50 flex justify-center">
      <span
        role="status"
        className={cx(
          'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium shadow-[0_2px_8px_oklch(0_0_0/0.15)]',
          online ? 'border-line bg-surface text-muted' : 'border-warn/40 bg-warn-soft text-warn',
        )}
      >
        <Icon name={online ? 'sync' : 'cloudOff'} size={14} />
        {online ? 'Syncing…' : 'Offline – will sync'}
      </span>
    </div>
  );
}

export function Toasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  useEffect(
    () =>
      subscribeToasts((t) => {
        setToasts((xs) => [...xs.slice(-2), t]);
        setTimeout(() => setToasts((xs) => xs.filter((x) => x.id !== t.id)), t.kind === 'error' ? 6000 : 2200);
      }),
    [],
  );
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(10.5rem+env(safe-area-inset-bottom))] z-50 flex flex-col items-center gap-2 px-4">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cx(
            'max-w-md rounded-xl px-4 py-2.5 text-sm font-medium shadow-[0_4px_16px_oklch(0_0_0/0.25)]',
            t.kind === 'error' ? 'bg-short text-white' : 'bg-fg text-bg',
          )}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}
