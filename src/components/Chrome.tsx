import { useEffect, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Icon, type IconName } from './icons';
import { cx } from './ui';
import { subscribeToasts, type Toast } from '../data/notify';
import { useStore } from '../data/store';

const TABS: Array<{ to: string; label: string; icon: IconName }> = [
  { to: '/', label: 'Today', icon: 'today' },
  { to: '/dashboard', label: 'Dashboard', icon: 'bubbles' },
  { to: '/calendar', label: 'Calendar', icon: 'calendar' },
  { to: '/timetable', label: 'Timetable', icon: 'timetable' },
  { to: '/settings', label: 'Settings', icon: 'dial' },
];

/** Floating pill tab bar; the active tab opens into a black capsule with its name. */
export function BottomNav() {
  return (
    <nav aria-label="Main" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <ul className="pointer-events-auto flex items-center gap-0.5 rounded-full border border-line/70 bg-[var(--nav)] p-1.5 shadow-[var(--shadow-float)] backdrop-blur-xl">
        {TABS.map((t) => (
          <li key={t.to}>
            <NavLink
              to={t.to}
              end={t.to === '/'}
              aria-label={t.label}
              className={({ isActive }) =>
                cx(
                  'press flex h-12 items-center rounded-full transition-[background-color,color,padding] duration-[420ms] ease-[var(--ease-out-expo)]',
                  isActive ? 'bg-ink pr-4 pl-3.5 text-on-ink' : 'px-3.5 text-muted hover:text-fg',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon name={t.icon} size={22} />
                  <span
                    className={cx(
                      'overflow-hidden text-sm font-semibold tracking-[-0.015em] whitespace-nowrap transition-[max-width,opacity,margin] duration-[420ms] ease-[var(--ease-out-expo)]',
                      isActive ? 'ml-2 max-w-24 opacity-100' : 'ml-0 max-w-0 opacity-0',
                    )}
                  >
                    {t.label}
                  </span>
                </>
              )}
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
    <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+0.6rem)] z-50 flex justify-center">
      <span
        role="status"
        className="pop inline-flex items-center gap-1.5 rounded-full bg-[oklch(0.16_0.01_30/0.82)] px-3.5 py-1.5 text-xs font-medium text-white shadow-[var(--shadow-float)] backdrop-blur-md"
      >
        <Icon name={online ? 'sync' : 'cloudOff'} size={14} className={online ? 'animate-spin [animation-duration:2.4s]' : ''} />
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
        setTimeout(() => setToasts((xs) => xs.filter((x) => x.id !== t.id)), t.kind === 'error' ? 6000 : 2400);
      }),
    [],
  );
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(11.5rem+env(safe-area-inset-bottom))] z-50 flex flex-col items-center gap-2 px-4">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cx(
            'pop flex max-w-md items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium shadow-[var(--shadow-float)]',
            t.kind === 'error' ? 'bg-short text-white' : 'bg-[oklch(0.16_0.008_30)] text-white',
          )}
        >
          {t.kind === 'success' && <Icon name="check" size={16} strokeWidth={2} className="text-[oklch(0.8_0.14_150)]" />}
          {t.kind === 'error' && <Icon name="alert" size={16} strokeWidth={2} />}
          {t.text}
        </div>
      ))}
    </div>
  );
}
