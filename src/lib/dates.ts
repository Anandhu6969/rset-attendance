/**
 * Calendar-date helpers. Every date in the app is a local `YYYY-MM-DD` string
 * (Asia/Kolkata). Arithmetic is done on UTC midnights of those calendar dates,
 * so the device's own timezone can never shift a date by one.
 */

export type DateStr = string;

export const APP_TIMEZONE = 'Asia/Kolkata';
const DAY_MS = 86_400_000;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isDateStr(value: unknown): value is DateStr {
  if (typeof value !== 'string') return false;
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

function toUtcMs(date: DateStr): number {
  const m = DATE_RE.exec(date);
  if (!m) throw new Error(`Invalid date string: ${date}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function fromUtcMs(ms: number): DateStr {
  return new Date(ms).toISOString().slice(0, 10);
}

export function makeDate(year: number, month1: number, day: number): DateStr {
  return fromUtcMs(Date.UTC(year, month1 - 1, day));
}

export function addDays(date: DateStr, n: number): DateStr {
  return fromUtcMs(toUtcMs(date) + n * DAY_MS);
}

/** Days from `a` to `b` (positive when b is later). */
export function diffDays(a: DateStr, b: DateStr): number {
  return Math.round((toUtcMs(b) - toUtcMs(a)) / DAY_MS);
}

/** ISO weekday: 1 = Monday … 7 = Sunday. */
export function weekday(date: DateStr): number {
  const js = new Date(toUtcMs(date)).getUTCDay(); // 0 = Sunday
  return js === 0 ? 7 : js;
}

export function minDate(a: DateStr, b: DateStr): DateStr {
  return a <= b ? a : b;
}

export function maxDate(a: DateStr, b: DateStr): DateStr {
  return a >= b ? a : b;
}

/** Inclusive list of dates from `from` to `to` (empty if from > to). */
export function eachDay(from: DateStr, to: DateStr): DateStr[] {
  const out: DateStr[] = [];
  if (from > to) return out;
  for (let ms = toUtcMs(from), end = toUtcMs(to); ms <= end; ms += DAY_MS) out.push(fromUtcMs(ms));
  return out;
}

/** Today's calendar date in the app timezone (Asia/Kolkata), regardless of device timezone. */
export function todayStr(now: Date = new Date(), timeZone: string = APP_TIMEZONE): DateStr {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function monthOf(date: DateStr): { year: number; month: number } {
  return { year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) };
}

export const WEEKDAY_SHORT = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export const WEEKDAY_LONG = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
export const MONTH_LONG = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;
export const MONTH_SHORT = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/**
 * Every date shown to the user is dd/mm/yyyy.
 *  - 'date'    → 05/12/2026
 *  - 'weekday' → Sat, 05/12/2026
 *  - 'dm'      → 05/12 (only where the year is obvious, e.g. chart ticks)
 */
export function formatDate(date: DateStr, style: 'date' | 'weekday' | 'dm' = 'date'): string {
  const [y, m, d] = date.split('-');
  if (style === 'dm') return `${d}/${m}`;
  const s = `${d}/${m}/${y}`;
  return style === 'weekday' ? `${WEEKDAY_SHORT[weekday(date)]}, ${s}` : s;
}
