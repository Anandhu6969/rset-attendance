import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon, type IconName } from './icons';
import type { Status, Subject } from '../lib/attendance';

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

// ───────────────────────────── Buttons ─────────────────────────────

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent text-on-accent hover:brightness-110 active:brightness-95',
  secondary: 'bg-raised text-fg border border-line hover:border-muted/50 active:bg-line/60',
  ghost: 'text-fg hover:bg-raised active:bg-line/60',
  danger: 'text-short border border-short/40 hover:bg-short-soft',
};

export function Button({
  variant = 'secondary',
  icon,
  size = 'md',
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: IconName; size?: 'md' | 'lg' | 'sm' }) {
  return (
    <button
      type="button"
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-[filter,background-color,border-color] duration-150 select-none',
        'disabled:opacity-45 disabled:pointer-events-none',
        size === 'lg' && 'min-h-14 px-5 text-base',
        size === 'md' && 'min-h-11 px-4 text-[15px]',
        size === 'sm' && 'min-h-9 px-3 text-sm',
        VARIANTS[variant],
        className,
      )}
      {...rest}
    >
      {icon && <Icon name={icon} size={size === 'sm' ? 16 : 20} />}
      {children}
    </button>
  );
}

export function IconButton({
  icon,
  label,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx(
        'inline-flex size-11 items-center justify-center rounded-xl text-muted hover:bg-raised hover:text-fg active:bg-line/60 transition-colors disabled:opacity-40',
        className,
      )}
      {...rest}
    >
      <Icon name={icon} />
    </button>
  );
}

// ───────────────────────────── Layout ─────────────────────────────

export function Page({ title, back, actions, children }: { title: ReactNode; back?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-xl px-4 pb-32">
      <header className="pt-safe sticky top-0 z-20 -mx-4 bg-bg/90 px-4 backdrop-blur-md">
        <div className="flex min-h-14 items-center gap-1">
          {back && (
            <Link to={back} aria-label="Back" className="-ml-2 inline-flex size-11 items-center justify-center rounded-xl text-muted hover:bg-raised hover:text-fg">
              <Icon name="left" />
            </Link>
          )}
          <h1 className="flex-1 truncate text-xl font-semibold tracking-tight">{title}</h1>
          {actions}
        </div>
      </header>
      <div>{children}</div>
    </div>
  );
}

export function Section({ title, description, action, children, id }: { title: string; description?: ReactNode; action?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="mt-8 first:mt-3">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-2xl border border-line bg-surface', className)}>{children}</div>;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-5 py-8 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="mt-1.5 text-sm text-muted">{children}</div>}
    </div>
  );
}

// ───────────────────────────── Inputs ─────────────────────────────

export const inputClass =
  'w-full min-h-11 rounded-xl border border-line bg-raised px-3 text-[15px] text-fg placeholder:text-muted/80 focus:border-accent focus:outline-none';

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: ReactNode }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3">
      <span className="flex-1">
        <span className="block text-[15px]">{label}</span>
        {description && <span className="block text-sm text-muted">{description}</span>}
      </span>
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span
        aria-hidden="true"
        className="relative h-7 w-12 shrink-0 rounded-full bg-line transition-colors peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-accent after:absolute after:top-1 after:left-1 after:size-5 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:after:translate-x-5"
      />
    </label>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  size = 'md',
  label,
}: {
  value: T | null;
  options: Array<{ value: T; label: ReactNode; tone?: 'safe' | 'short' | 'muted' | 'accent' }>;
  onChange: (v: T) => void;
  size?: 'md' | 'sm';
  label: string;
}) {
  const tones = {
    safe: 'bg-safe-soft text-safe border-safe/40',
    short: 'bg-short-soft text-short border-short/40',
    muted: 'bg-raised text-fg border-muted/40',
    accent: 'bg-accent-soft text-accent border-accent/40',
  };
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1.5">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cx(
              'flex-1 rounded-lg border px-2 font-medium transition-colors duration-150',
              size === 'md' ? 'min-h-11 text-sm' : 'min-h-9 text-[13px]',
              on ? tones[o.tone ?? 'accent'] : 'border-transparent bg-raised text-muted hover:text-fg',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Stepper({ value, onChange, min = 0, max = 99, label }: { value: number; onChange: (v: number) => void; min?: number; max?: number; label: string }) {
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <IconButton icon="minus" label={`Decrease ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))} className="border border-line" />
      <span className="min-w-8 text-center text-lg font-semibold tabular-nums">{value}</span>
      <IconButton icon="plus" label={`Increase ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))} className="border border-line" />
    </div>
  );
}

// ───────────────────────────── Sheet ─────────────────────────────

/** Bottom sheet built on <dialog> (focus trapping, Escape and back-drop close for free). */
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="sheet"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      {open && (
        <div className="flex max-h-[88dvh] flex-col">
          <div className="flex items-center gap-2 border-b border-line px-5 py-3">
            <h2 className="flex-1 text-lg font-semibold">{title}</h2>
            <IconButton icon="x" label="Close" onClick={onClose} className="-mr-2" />
          </div>
          <div className="overflow-y-auto px-5 py-4">{children}</div>
          {footer && <div className="pb-safe border-t border-line px-5 py-3">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

// ───────────────────────────── Domain bits ─────────────────────────────

export function SubjectDot({ color, className }: { color: string; className?: string }) {
  return <span aria-hidden="true" className={cx('inline-block size-2.5 shrink-0 rounded-full', className)} style={{ background: color }} />;
}

export function SubjectLabel({ subject, fallback }: { subject: Subject | undefined; fallback?: string }) {
  if (!subject) return <span className="text-muted italic">{fallback ?? 'Unknown subject'}</span>;
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <SubjectDot color={subject.color} />
      <span className="truncate">{subject.short || subject.name}</span>
    </span>
  );
}

export const STATUS_TEXT: Record<Status, string> = { safe: 'Safe', borderline: 'Borderline', short: 'Short', nodata: 'No classes yet' };
export const STATUS_TONE: Record<Status, string> = {
  safe: 'bg-safe-soft text-safe',
  borderline: 'bg-warn-soft text-warn',
  short: 'bg-short-soft text-short',
  nodata: 'bg-raised text-muted',
};
export const STATUS_FG: Record<Status, string> = { safe: 'text-safe', borderline: 'text-warn', short: 'text-short', nodata: 'text-muted' };

export function Pill({ tone, children, icon }: { tone: string; children: ReactNode; icon?: IconName }) {
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap', tone)}>
      {icon && <Icon name={icon} size={14} strokeWidth={2.25} />}
      {children}
    </span>
  );
}

export function formatPct(p: number | null, rounding: boolean): string {
  if (p === null) return '—';
  return rounding ? `${Math.round(p)}%` : `${(Math.floor(p * 10 + 1e-9) / 10).toFixed(1)}%`;
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}
