import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { dayState, type DayState } from '../lib/attendance';
import { addDays, makeDate, monthOf, weekday } from '../lib/dates';
import { useData } from '../data/store';
import { IconButton, Page, cx } from '../components/ui';

const STATE_STYLE: Record<DayState, string> = {
  confirmed: 'bg-safe-soft text-safe',
  pending: 'bg-warn-soft text-warn',
  holiday: 'bg-raised text-fg ring-1 ring-inset ring-muted/40',
  paused: 'bg-paused-soft text-paused',
  noclass: 'text-muted',
  upcoming: 'text-fg',
  outside: 'text-muted/50',
};

const LEGEND: Array<{ state: DayState; label: string }> = [
  { state: 'confirmed', label: 'Confirmed' },
  { state: 'pending', label: 'Pending' },
  { state: 'holiday', label: 'Holiday' },
  { state: 'paused', label: 'Paused' },
];

export function CalendarScreen() {
  const { data, today } = useData();
  const navigate = useNavigate();
  const [cursor, setCursor] = useState(() => monthOf(today));

  const cells = useMemo(() => {
    const first = makeDate(cursor.year, cursor.month, 1);
    const start = addDays(first, -(weekday(first) - 1)); // back to Monday
    return Array.from({ length: 42 }, (_, i) => addDays(start, i));
  }, [cursor]);
  const visible = cells[35].slice(5, 7) === String(cursor.month).padStart(2, '0') ? cells : cells.slice(0, 35);

  const shift = (n: number) => {
    const m = cursor.month - 1 + n;
    setCursor({ year: cursor.year + Math.floor(m / 12), month: ((m % 12) + 12) % 12 + 1 });
  };
  const monthName = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(cursor.year, cursor.month - 1, 1)),
  );

  return (
    <Page title="Calendar">
      <div className="flex items-center justify-between">
        <IconButton icon="left" label="Previous month" onClick={() => shift(-1)} />
        <h2 className="text-base font-semibold">{monthName}</h2>
        <IconButton icon="right" label="Next month" onClick={() => shift(1)} />
      </div>

      <div className="mt-2 grid grid-cols-7 gap-1 text-center text-xs text-muted" aria-hidden="true">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <div key={i} className="py-1">
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1" role="grid" aria-label={monthName}>
        {visible.map((d) => {
          const inMonth = d.slice(5, 7) === String(cursor.month).padStart(2, '0');
          const st = dayState(d, data, today);
          const rec = data.days[d];
          const hasAbsence = !!rec?.confirmed && !rec.holiday && rec.entries.some((e) => e.status === 'absent');
          const hasSwap = !!rec?.entries.some((e) => e.actualSubjectId !== null);
          return (
            <button
              key={d}
              type="button"
              onClick={() => navigate(d === today ? '/' : `/day/${d}`)}
              aria-label={`${d}: ${st}`}
              className={cx(
                'relative flex aspect-square flex-col items-center justify-center rounded-xl text-[15px] font-medium tabular-nums transition-[filter] hover:brightness-110',
                STATE_STYLE[st],
                !inMonth && 'opacity-35',
                d === today && 'ring-2 ring-accent ring-offset-2 ring-offset-bg',
              )}
            >
              {Number(d.slice(8))}
              <span className="absolute bottom-1.5 flex gap-0.5">
                {hasAbsence && <span className="size-1.5 rounded-full bg-short" />}
                {hasSwap && <span className="size-1.5 rounded-full bg-accent" />}
              </span>
            </button>
          );
        })}
      </div>

      <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted">
        {LEGEND.map((l) => (
          <li key={l.state} className="flex items-center gap-2">
            <span className={cx('size-4 rounded-md', STATE_STYLE[l.state])} />
            {l.label}
          </li>
        ))}
        <li className="flex items-center gap-2">
          <span className="size-1.5 rounded-full bg-short" /> Absence
        </li>
        <li className="flex items-center gap-2">
          <span className="size-1.5 rounded-full bg-accent" /> Swap
        </li>
      </ul>
      <p className="mt-4 text-sm text-muted">Tap any day to view or edit it. You can also mark future holidays in advance.</p>
    </Page>
  );
}
