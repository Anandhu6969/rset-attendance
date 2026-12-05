import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon, type IconName } from './icons';
import type { Status, Subject } from '../lib/attendance';
import { formatDate, isDateStr, type DateStr } from '../lib/dates';

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

// ───────────────────────────── Buttons ─────────────────────────────

type Variant = 'primary' | 'secondary' | 'surface' | 'ghost' | 'danger' | 'light' | 'frost';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-ink text-on-ink hover:opacity-90',
  secondary: 'bg-raised text-fg hover:bg-line',
  surface: 'bg-surface text-fg shadow-[var(--shadow-card)] hover:bg-raised',
  ghost: 'text-fg hover:bg-raised',
  danger: 'bg-short-soft text-short hover:brightness-95',
  light: 'bg-white text-[oklch(0.19_0.008_30)] shadow-[0_6px_18px_-8px_oklch(0.2_0.1_30/0.5)] hover:bg-white/90',
  frost: 'frost text-white hover:bg-white/25',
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
        'press inline-flex items-center justify-center gap-2 rounded-full font-medium select-none',
        'disabled:pointer-events-none disabled:opacity-40',
        size === 'lg' && 'min-h-14 px-6 text-[16px]',
        size === 'md' && 'min-h-12 px-5 text-[15px]',
        size === 'sm' && 'min-h-10 px-4 text-sm',
        VARIANTS[variant],
        className,
      )}
      {...rest}
    >
      {icon && <Icon name={icon} size={size === 'sm' ? 17 : 19} />}
      {children}
    </button>
  );
}

/**
 * The pill-and-circle action from the reference: a wide pill for the label and a
 * round button at its end carrying the glyph. Both halves are one button.
 */
export function CtaButton({
  label,
  icon = 'arrowRight',
  tone = 'ink',
  className,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: ReactNode; icon?: IconName; tone?: 'ink' | 'white' | 'quiet' }) {
  const pill = {
    ink: 'bg-ink text-on-ink',
    white: 'bg-white text-[oklch(0.19_0.008_30)]',
    quiet: 'bg-raised text-muted',
  }[tone];
  return (
    <button
      type="button"
      disabled={disabled}
      className={cx('press group flex w-full items-center gap-1.5 text-left disabled:cursor-default', className)}
      {...rest}
    >
      <span className={cx('flex min-h-14 flex-1 items-center justify-center rounded-full px-5 text-[16px] font-semibold tracking-[-0.015em]', pill)}>{label}</span>
      <span
        className={cx(
          'flex size-14 shrink-0 items-center justify-center rounded-full transition-transform duration-300 ease-[var(--ease-out-expo)] group-enabled:group-hover:translate-x-0.5',
          pill,
        )}
      >
        <Icon name={icon} size={22} strokeWidth={1.8} />
      </span>
    </button>
  );
}

export function IconButton({
  icon,
  label,
  className,
  tone = 'plain',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string; tone?: 'plain' | 'frost' | 'raised' | 'ink' }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx(
        'press inline-flex size-11 shrink-0 items-center justify-center rounded-full disabled:opacity-35',
        tone === 'plain' && 'text-muted hover:bg-raised hover:text-fg',
        tone === 'raised' && 'bg-raised text-fg hover:bg-line',
        tone === 'frost' && 'frost text-white hover:bg-white/25',
        tone === 'ink' && 'bg-ink text-on-ink hover:opacity-90',
        className,
      )}
      {...rest}
    >
      <Icon name={icon} />
    </button>
  );
}

// ───────────────────────────── Layout ─────────────────────────────

/**
 * Every screen: a gradient panel holding the figure that matters, then the work
 * area on the pale ground below.
 */
export function Screen({ hero, children, heroClassName, dock }: { hero: ReactNode; children: ReactNode; heroClassName?: string; dock?: ReactNode }) {
  return (
    <div className="min-h-dvh pb-40">
      <header className={cx('hero pt-safe rounded-b-[2rem] pb-7', heroClassName)}>
        <div className="mx-auto w-full max-w-xl px-5">{hero}</div>
      </header>
      <main className="enter mx-auto w-full max-w-xl px-4 pt-5">{children}</main>
      {dock && (
        <div className="fixed inset-x-0 z-30 bg-gradient-to-t from-bg from-60% to-transparent pt-8" style={{ bottom: 'calc(max(0.75rem, env(safe-area-inset-bottom)) + 4.25rem)' }}>
          <div className="enter-late mx-auto max-w-xl px-4 pb-3">{dock}</div>
        </div>
      )}
    </div>
  );
}

/** Top row of a gradient panel: back link or title on the left, frosted buttons on the right. */
export function HeroBar({ back, title, actions }: { back?: string; title?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex min-h-16 items-center gap-2 pt-2">
      {back && (
        <Link to={back} aria-label="Back" className="press frost inline-flex size-11 items-center justify-center rounded-full text-white hover:bg-white/25">
          <Icon name="arrowLeft" />
        </Link>
      )}
      <div className="min-w-0 flex-1 truncate text-[15px] font-medium text-white/80">{title}</div>
      {actions}
    </div>
  );
}

export function HeroTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mt-3">
      <h1 className="text-[2.6rem] leading-[1.02] font-light tracking-[-0.04em] text-balance">{children}</h1>
      {sub && <div className="mt-2 text-[15px] text-white/75">{sub}</div>}
    </div>
  );
}

export function Section({ title, description, action, children, id }: { title: string; description?: ReactNode; action?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="mt-9 scroll-mt-6 first:mt-1">
      <div className="mb-3 flex items-end justify-between gap-3 px-1">
        <div>
          <h2 className="text-[19px] font-semibold tracking-[-0.025em]">{title}</h2>
          {description && <p className="mt-1 max-w-[60ch] text-sm leading-snug text-muted">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('card', className)}>{children}</div>;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-[1.375rem] border border-dashed border-muted/35 px-5 py-8 text-center">
      <p className="font-semibold tracking-[-0.015em]">{title}</p>
      {children && <div className="mt-1.5 text-sm text-muted">{children}</div>}
    </div>
  );
}

// ───────────────────────────── Inputs ─────────────────────────────

export const inputClass =
  'w-full min-h-12 rounded-2xl border border-transparent bg-raised px-4 text-[15px] text-fg placeholder:text-muted transition-colors focus:border-accent focus:bg-surface focus:outline-none';

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block px-1 text-[13px] font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block px-1 text-xs leading-snug text-muted">{hint}</span>}
    </label>
  );
}

/**
 * A date input that always reads dd/mm/yyyy, whatever the phone's locale. The visible
 * box shows the formatted date; the real (invisible) native date input sits on top of
 * it, so a tap opens the phone's own date picker.
 */
export function DateField({
  value,
  onChange,
  label,
  clearable = false,
  placeholder = 'dd/mm/yyyy',
}: {
  value: DateStr | null;
  onChange: (v: DateStr | null) => void;
  label: string;
  clearable?: boolean;
  placeholder?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const valid = isDateStr(value);
  return (
    <div className="flex items-center gap-1">
      <div className="relative flex-1">
        <div aria-hidden="true" className={cx(inputClass, 'flex items-center justify-between tnum', !valid && 'text-muted')}>
          {valid ? formatDate(value) : placeholder}
          <Icon name="calendar" size={18} className="text-muted" />
        </div>
        <input
          ref={ref}
          type="date"
          aria-label={label}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value || null)}
          onClick={() => {
            try {
              ref.current?.showPicker?.();
            } catch {
              /* some browsers only open it from the field itself */
            }
          }}
          className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </div>
      {clearable && value && <IconButton icon="x" label={`Clear ${label}`} onClick={() => onChange(null)} />}
    </div>
  );
}

export function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: ReactNode }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-4">
      <span className="flex-1">
        <span className="block text-[15px] font-medium">{label}</span>
        {description && <span className="mt-0.5 block text-sm leading-snug text-muted">{description}</span>}
      </span>
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span
        aria-hidden="true"
        className="relative h-[30px] w-[50px] shrink-0 rounded-full bg-line transition-colors duration-300 peer-checked:bg-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent after:absolute after:top-[3px] after:left-[3px] after:size-6 after:rounded-full after:bg-surface after:shadow-[0_2px_6px_oklch(0_0_0/0.2)] after:transition-transform after:duration-300 after:ease-[var(--ease-out-expo)] peer-checked:after:translate-x-5"
      />
    </label>
  );
}

const SEG_TONE = {
  safe: 'text-safe',
  short: 'text-short',
  muted: 'text-fg',
  accent: 'text-fg',
} as const;

/** Segmented control with a sliding white thumb. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  size = 'md',
  label,
  frost = false,
}: {
  value: T | null;
  options: Array<{ value: T; label: ReactNode; tone?: keyof typeof SEG_TONE }>;
  onChange: (v: T) => void;
  size?: 'md' | 'sm';
  label: string;
  /** Translucent track with a white thumb, for the gradient panels. */
  frost?: boolean;
}) {
  const index = options.findIndex((o) => o.value === value);
  return (
    <div role="radiogroup" aria-label={label} className={cx('relative flex rounded-full p-1', frost ? 'frost' : 'bg-raised')}>
      {index >= 0 && (
        <span
          aria-hidden="true"
          className={cx(
            'absolute top-1 bottom-1 left-1 rounded-full shadow-[0_1px_2px_oklch(0_0_0/0.08),0_4px_12px_-6px_oklch(0_0_0/0.25)] transition-transform duration-[380ms] ease-[var(--ease-out-expo)]',
            frost ? 'bg-white' : 'bg-surface dark:bg-line',
          )}
          style={{ width: `calc((100% - 0.5rem) / ${options.length})`, transform: `translateX(${index * 100}%)` }}
        />
      )}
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
              'relative z-10 flex-1 rounded-full px-2 font-medium transition-colors duration-200',
              size === 'md' ? 'min-h-10 text-sm' : 'min-h-9 text-[13px]',
              frost
                ? on
                  ? 'text-[oklch(0.19_0.008_30)]'
                  : 'text-white/85 hover:text-white'
                : on
                  ? SEG_TONE[o.tone ?? 'accent']
                  : 'text-muted hover:text-fg',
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
    <div className="flex items-center gap-1 rounded-full bg-raised p-1" role="group" aria-label={label}>
      <IconButton icon="minus" label={`Decrease ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))} className="size-10 bg-surface text-fg shadow-sm" />
      <span className="min-w-9 text-center text-lg font-semibold tnum">{value}</span>
      <IconButton icon="plus" label={`Increase ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))} className="size-10 bg-surface text-fg shadow-sm" />
    </div>
  );
}

// ───────────────────────────── Sheet ─────────────────────────────

/** Bottom sheet built on <dialog> (focus trapping, Escape and backdrop close for free). */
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
        <div className="flex max-h-[90dvh] flex-col">
          <div aria-hidden="true" className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-line sm:hidden" />
          <div className="flex items-center gap-2 px-6 pt-4 pb-2">
            <h2 className="flex-1 text-[22px] font-semibold tracking-[-0.03em]">{title}</h2>
            <IconButton icon="x" label="Close" tone="raised" onClick={onClose} className="-mr-2 size-10" />
          </div>
          <div className="overflow-y-auto px-6 pt-2 pb-5">{children}</div>
          {footer && <div className="pb-safe px-6 pt-2 pb-5">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

// ───────────────────────────── Figures ─────────────────────────────

/** Animate a number towards its target (exponential ease-out); instant when motion is reduced. */
export function useCountUp(target: number | null, duration = 900): number | null {
  const [shown, setShown] = useState<number | null>(target);
  const from = useRef<number>(0);
  useEffect(() => {
    if (target === null) {
      setShown(null);
      return;
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(target);
      from.current = target;
      return;
    }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const e = 1 - Math.pow(2, -10 * t);
      const v = t >= 1 ? target : a + (target - a) * e;
      setShown(v);
      if (t < 1) raf = requestAnimationFrame(tick);
      else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return shown;
}

/** A percentage set like the reference's balance: whole part full strength, decimals dimmed. */
export function Figure({ value, rounding, className, animate = true }: { value: number | null; rounding: boolean; className?: string; animate?: boolean }) {
  const counted = useCountUp(animate ? value : null);
  const v = animate ? counted : value;
  if (v === null || value === null) return <span className={cx('tnum', className)}>—</span>;
  const text = formatPct(v, rounding);
  const m = /^(\d+)(\.\d)?%$/.exec(text);
  return (
    <span className={cx('tnum whitespace-nowrap', className)} aria-label={formatPct(value, rounding)}>
      <span aria-hidden="true">
        {m ? m[1] : text}
        <span className="opacity-55">{m?.[2] ?? ''}%</span>
      </span>
    </span>
  );
}

// ───────────────────────────── Domain bits ─────────────────────────────

export function SubjectDot({ color, className }: { color: string; className?: string }) {
  return <span aria-hidden="true" className={cx('inline-block size-2.5 shrink-0 rounded-full', className)} style={{ background: color }} />;
}

/** A subject's mark: its short name's initials in a tinted disc (no invented logos). */
export function SubjectBadge({ subject, size = 40 }: { subject: Subject | undefined; size?: number }) {
  const label = (subject?.short || subject?.name || '?')
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
  const color = subject?.color ?? 'var(--muted)';
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full text-[13px] font-semibold tracking-[-0.02em]"
      style={{ width: size, height: size, background: `color-mix(in oklch, ${color} 18%, var(--surface))`, color: `color-mix(in oklch, ${color} 62%, var(--fg))` }}
    >
      {label}
    </span>
  );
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
export const STATUS_DOT: Record<Status, string> = { safe: 'bg-safe', borderline: 'bg-warn', short: 'bg-short', nodata: 'bg-muted' };

export function Pill({ tone, children, icon }: { tone: string; children: ReactNode; icon?: IconName }) {
  return (
    <span className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[13px] leading-none font-medium whitespace-nowrap', tone)}>
      {icon && <Icon name={icon} size={14} strokeWidth={2} />}
      {children}
    </span>
  );
}

/** Translucent chip for use on the gradient panels. */
export function FrostChip({ children, icon }: { children: ReactNode; icon?: IconName }) {
  return (
    <span className="frost inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] leading-none font-medium whitespace-nowrap text-white">
      {icon && <Icon name={icon} size={14} strokeWidth={2} />}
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
